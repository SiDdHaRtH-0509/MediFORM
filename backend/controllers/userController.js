const User = require('../models/User');
const Referral = require('../models/Referral');
const Transfer = require('../models/Transfer');
const Screening = require('../models/Screening');
const FollowUp = require('../models/FollowUp');
const Consent = require('../models/Consent');
const Notification = require('../models/Notification');
const MonitoringAlert = require('../models/MonitoringAlert');
const DoctorCredentialVerification = require('../models/DoctorCredentialVerification');
const auditService = require('../services/auditService');
const escapeRegex = require('../utils/escapeRegex');

exports.getProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId).select('-password');
    if (!user) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User profile not found.' } });
    }
    return res.status(200).json({ success: true, profile: user });
  } catch (err) {
    return res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: err.message } });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const { hospitalName, specialization, department } = req.body;
    const user = await User.findById(req.user.userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User not found.' } });
    }

    let reverificationTriggered = false;
    if (user.role === 'doctor') {
      if (hospitalName && hospitalName.trim() !== user.hospitalName) {
        if (user.verificationStatus === 'VERIFIED') {
          user.verificationStatus = 'RESUBMISSION_REQUIRED';
          reverificationTriggered = true;
          await DoctorCredentialVerification.updateOne(
            { doctorId: user._id },
            { $set: { status: 'RESUBMISSION_REQUIRED', reviewNotes: 'Material credential change detected (Hospital Affiliation via legacy profile endpoint). Re-verification required.' } }
          );
          await auditService.recordAuditLog({
            action: 'CREDENTIALS_REVERIFICATION_TRIGGERED',
            actorId: user._id,
            actorRole: user.role,
            details: { doctorId: user._id, changedField: 'Hospital Affiliation', outcome: 'SUCCESS' }
          });
        }
        user.hospitalName = hospitalName.trim();
      }
      if (specialization) user.specialization = specialization.trim();
      if (department) user.department = department.trim();
    }
    await user.save();

    return res.status(200).json({
      success: true,
      reverificationTriggered,
      profile: {
        id: user._id,
        username: user.username,
        role: user.role,
        hospitalName: user.hospitalName,
        specialization: user.specialization,
        department: user.department,
        verificationStatus: user.verificationStatus
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: err.message } });
  }
};

/**
 * Doctor Directory: Search and filter registered eligible doctors
 */
exports.getDoctorsDirectory = async (req, res) => {
  try {
    const { search, specialization, hospital } = req.query;
    const query = { role: 'doctor' };

    if (search && search.trim()) {
      const s = escapeRegex(search.trim());
      query.$or = [
        { name: new RegExp(s, 'i') },
        { username: new RegExp(s, 'i') },
        { email: new RegExp(s, 'i') }
      ];
    }

    if (specialization && specialization.trim()) {
      query.specialization = new RegExp(`^${escapeRegex(specialization.trim())}$`, 'i');
    }

    if (hospital && hospital.trim()) {
      query.hospitalName = new RegExp(escapeRegex(hospital.trim()), 'i');
    }

    const doctors = await User.find(query)
      .select('_id name username email hospitalName specialization department isEmailVerified verificationStatus yearsOfExperience professionalDesignation createdAt')
      .sort({ name: 1, hospitalName: 1 });

    return res.status(200).json({
      success: true,
      count: doctors.length,
      doctors: doctors.map(doc => ({
        id: doc._id,
        doctorId: doc._id,
        name: doc.name || doc.username,
        username: doc.username,
        email: doc.email,
        hospital: doc.hospitalName,
        hospitalName: doc.hospitalName,
        specialization: doc.specialization || 'General Medicine',
        department: doc.department || 'Emergency / Triage',
        isEmailVerified: Boolean(doc.isEmailVerified),
        verificationStatus: doc.verificationStatus || 'UNVERIFIED',
        isVerified: doc.verificationStatus === 'VERIFIED',
        yearsOfExperience: doc.yearsOfExperience || 0,
        professionalDesignation: doc.professionalDesignation || ''
      }))
    });
  } catch (err) {
    return res.status(500).json({
      success: false,
      error: { code: 'SERVER_ERROR', message: err.message || 'Error retrieving doctor directory.' }
    });
  }
};

exports.deleteProfile = async (req, res) => {
  try {
    const userId = req.user.userId;
    const requestedHardDelete = req.body?.mode === 'HARD_DELETE' || req.query?.mode === 'HARD_DELETE';
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({ success: false, error: { code: 'NOT_FOUND', message: 'User profile not found.' } });
    }

    if (user.accountStatus === 'DEACTIVATED') {
      await auditService.recordAuditLog({
        action: 'ACCOUNT_DELETION_REJECTED',
        actorId: user._id,
        actorRole: user.role,
        details: { accountId: user._id, role: user.role, denialCode: 'ALREADY_DEACTIVATED', outcome: 'DENIED' }
      });
      return res.status(409).json({
        success: false,
        error: { code: 'ALREADY_DEACTIVATED', message: 'Account is already deactivated.' }
      });
    }

    const activeReferralStatuses = ['PENDING', 'ACKNOWLEDGED', 'ACCEPTED', 'IN_TRANSIT', 'IN_PROGRESS', 'FOLLOW_UP_REQUIRED', 'REJECTED'];
    const activeFollowUpStatuses = ['SCHEDULED', 'UPCOMING', 'DUE', 'OVERDUE', 'MISSED'];
    const usernameRx = user.username ? new RegExp(`^${escapeRegex(user.username)}$`, 'i') : null;

    const [
      activeReferrals,
      totalReferrals,
      activeTransfers,
      totalTransfers,
      totalScreenings,
      activeFollowUps,
      totalFollowUps,
      totalConsents,
      totalNotifications,
      totalAlerts,
      totalVerifications
    ] = await Promise.all([
      Referral.countDocuments({
        status: { $in: activeReferralStatuses },
        $or: [
          { referringDoctorId: user._id },
          { receivingDoctorId: user._id },
          ...(usernameRx ? [{ patientId: usernameRx }] : [])
        ]
      }),
      Referral.countDocuments({
        $or: [
          { referringDoctorId: user._id },
          { receivingDoctorId: user._id },
          ...(usernameRx ? [{ patientId: usernameRx }] : [])
        ]
      }),
      Transfer.countDocuments({
        status: { $in: ['IN_TRANSIT', 'DISCREPANCY', 'UPDATED'] },
        $or: [
          { issuerUserId: user._id },
          { recipientUserIds: user._id },
          ...(usernameRx ? [{ pid: usernameRx }] : [])
        ]
      }),
      Transfer.countDocuments({
        $or: [
          { issuerUserId: user._id },
          { recipientUserIds: user._id },
          ...(usernameRx ? [{ pid: usernameRx }] : [])
        ]
      }),
      Screening.countDocuments({
        $or: [
          { recordedByUserId: user._id },
          ...(usernameRx ? [{ pid: usernameRx }] : [])
        ]
      }),
      FollowUp.countDocuments({
        status: { $in: activeFollowUpStatuses },
        $or: [
          { responsibleDoctorId: user._id },
          { patientUserId: user._id },
          ...(usernameRx ? [{ patientId: usernameRx }] : [])
        ]
      }),
      FollowUp.countDocuments({
        $or: [
          { responsibleDoctorId: user._id },
          { patientUserId: user._id },
          ...(usernameRx ? [{ patientId: usernameRx }] : [])
        ]
      }),
      Consent.countDocuments({
        $or: [
          { patientUserId: user._id },
          { authorizedDoctorId: user._id },
          ...(usernameRx ? [{ patientId: usernameRx }] : [])
        ]
      }),
      Notification.countDocuments({
        $or: [{ recipientUserId: user._id }, ...(usernameRx ? [{ recipientPatientId: usernameRx }] : [])]
      }),
      MonitoringAlert.countDocuments({
        $or: [{ responsibleDoctorId: user._id }, { referringDoctorId: user._id }]
      }),
      DoctorCredentialVerification.countDocuments({
        $or: [{ doctorId: user._id }, { reviewerId: user._id }]
      })
    ]);

    const activeDependencies = activeReferrals + activeTransfers + activeFollowUps;
    const retainedRecords = totalReferrals + totalTransfers + totalScreenings + totalFollowUps +
      totalConsents + totalNotifications + totalAlerts + totalVerifications;

    const reasonCode = auditService.normalizeToSafeReasonCode(req.body?.reason) || 'USER_REQUESTED';

    await auditService.recordAuditLog({
      action: 'ACCOUNT_DELETION_REQUESTED',
      actorId: user._id,
      actorRole: user.role,
      details: { accountId: user._id, role: user.role, activeDependencies, retainedRecords, outcome: 'RECORDED' }
    });

    // Never allow irreversible hard deletion when any active or retained clinical/verification record exists.
    if (requestedHardDelete && retainedRecords > 0) {
      await auditService.recordAuditLog({
        action: 'ACCOUNT_DELETION_REJECTED',
        actorId: user._id,
        actorRole: user.role,
        details: { accountId: user._id, role: user.role, denialCode: 'RETENTION_RECORDS_EXIST', activeDependencies, outcome: 'DENIED' }
      });
      return res.status(409).json({
        success: false,
        error: {
          code: 'RETENTION_RECORDS_EXIST',
          message: 'Account cannot be permanently deleted because clinical, consent, or credential verification records must be retained. Deactivate the account instead.'
        },
        dependencies: { activeReferrals, activeTransfers, activeFollowUps, retainedRecords }
      });
    }

    // If zero dependencies AND zero retained historical records AND explicit hard-delete requested, allow removal.
    if (requestedHardDelete && retainedRecords === 0) {
      await User.findByIdAndDelete(user._id);
      await auditService.recordAuditLog({
        action: 'ACCOUNT_DELETED',
        actorId: user._id,
        actorRole: user.role,
        details: { accountId: user._id, role: user.role, outcome: 'SUCCESS' }
      });
      return res.status(200).json({
        success: true,
        outcome: 'PERMANENTLY_DELETED',
        message: 'Account permanently deleted (no clinical or verification records existed).'
      });
    }

    // Default safe retention policy: deactivate account, revoke all active JWT sessions, preserve all historical records & attribution.
    user.accountStatus = 'DEACTIVATED';
    user.deactivatedAt = new Date();
    user.deletionRequestedAt = new Date();
    user.deletionReasonCode = reasonCode;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    await auditService.recordAuditLog({
      action: 'ACCOUNT_SESSION_REVOKED',
      actorId: user._id,
      actorRole: user.role,
      details: { accountId: user._id, role: user.role, reasonCode: 'ACCOUNT_DEACTIVATED', outcome: 'SUCCESS' }
    });

    await auditService.recordAuditLog({
      action: 'ACCOUNT_DEACTIVATED',
      actorId: user._id,
      actorRole: user.role,
      details: { accountId: user._id, role: user.role, reasonCode, retainedRecords, outcome: 'SUCCESS' }
    });

    return res.status(200).json({
      success: true,
      outcome: 'DEACTIVATED_RECORDS_RETAINED',
      message: activeDependencies > 0
        ? 'Account deactivated and active sessions revoked. Active clinical/referral records remain intact and require institutional handover.'
        : 'Account deactivated and active sessions revoked. Historical clinical and verification records remain retained per accountability policy.',
      dependencies: {
        activeReferrals,
        activeTransfers,
        activeFollowUps,
        totalVerifications,
        retainedRecords
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, error: { code: 'SERVER_ERROR', message: err.message } });
  }
};
