import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '@/models/User';
import Volunteer from '@/models/Volunteer';
import { volunteerInvitationEmail } from '@/lib/email-templates';
import { createResetToken } from '@/lib/password-reset';
import { isMailConfigured, sendMail } from '@/lib/mailer';
import { SITE_URL } from '@/lib/site';

async function sendVolunteerInvite(volunteer) {
  const recipient = volunteer.email.trim().toLowerCase();
  const { token } = await createResetToken({ email: recipient, purpose: 'invite' });
  const setNewPasswordLink = `${SITE_URL}/candidate/reset?token=${token}`;
  const loginLink = `${SITE_URL}/candidate/login/`;
  const name = volunteer.name?.trim() || 'volunteer';

  let mailSent = false;
  let mailError = null;
  try {
    const result = await sendMail({
      to: recipient,
      ...volunteerInvitationEmail({ name, setNewPasswordLink, loginLink }),
    });
    mailSent = !result?.dev;
  } catch (error) {
    console.error('Failed to notify volunteer:', error);
    mailError = error;
  }

  return { setNewPasswordLink, mailSent, mailError };
}

function publicInviteData(result, volunteer) {
  return {
    email: volunteer.email,
    mailSent: result.mailSent,
    ...(!isMailConfigured() && process.env.NODE_ENV !== 'production'
      ? { setNewPasswordLink: result.setNewPasswordLink }
      : {}),
  };
}

export async function approveVolunteerApplication(id, expectedStatus) {
  const volunteer = await Volunteer.findById(id);
  if (!volunteer) return { success: false, status: 404, error: 'Volunteer not found' };

  const previousStatus = volunteer.status;
  if (expectedStatus && expectedStatus !== previousStatus) {
    return { success: false, status: 409, error: 'This application changed. Refresh the list and review it again.' };
  }
  if (previousStatus !== 'approved') {
    const claim = await Volunteer.updateOne({ _id: id, status: previousStatus }, { $set: { status: 'approved' } });
    if (!claim.modifiedCount) {
      return { success: false, status: 409, error: 'This application changed. Refresh the list and review it again.' };
    }
  }

  let completed = false;
  try {
    const email = volunteer.email.trim().toLowerCase();
    let user = await User.findOne({ email });
    if (user && user.role !== 'volunteer') {
      return { success: false, status: 409, error: 'This email already belongs to an admin account.' };
    }
    if (!user) {
      const temporaryPasswordHash = await bcrypt.hash(randomBytes(32).toString('hex'), 12);
      try {
        user = await User.create({
          name: volunteer.name,
          email,
          password: temporaryPasswordHash,
          role: 'volunteer',
        });
      } catch (error) {
        if (error?.code !== 11000) throw error;
        user = await User.findOne({ email });
        if (!user || user.role !== 'volunteer') {
          return { success: false, status: 409, error: 'This email already belongs to a different account.' };
        }
      }
    }

    const invite = await sendVolunteerInvite(volunteer);
    if (invite.mailError && process.env.NODE_ENV === 'production') {
      return { success: false, status: 502, error: 'The volunteer was not notified because email delivery failed.' };
    }
    completed = true;
    return {
      success: true,
      data: { approved: true, userRole: user.role, ...publicInviteData(invite, volunteer) },
    };
  } finally {
    if (!completed && previousStatus !== 'approved') {
      await Volunteer.updateOne({ _id: id, status: 'approved' }, { $set: { status: previousStatus } });
    }
  }
}

export async function rejectVolunteerApplication(id) {
  const result = await Volunteer.updateOne(
    { _id: id, status: { $in: ['pending', 'contacted'] } },
    { $set: { status: 'rejected' } },
  );
  if (result.modifiedCount) return { success: true, data: { rejected: true } };

  const volunteer = await Volunteer.findById(id).select('status').lean();
  if (!volunteer) return { success: false, status: 404, error: 'Volunteer not found' };
  if (volunteer.status === 'rejected') return { success: true, data: { rejected: true } };
  return { success: false, status: 409, error: 'This application is approved. Manage access from Approved.' };
}

export async function resendVolunteerInvite(id) {
  const volunteer = await Volunteer.findById(id);
  if (!volunteer) return { success: false, status: 404, error: 'Volunteer not found' };
  const user = await User.findOne({ email: volunteer.email.trim().toLowerCase() });
  if (volunteer.status !== 'approved' || !user || user.role !== 'volunteer') {
    return { success: false, status: 409, error: 'This volunteer has not been approved yet.' };
  }

  const invite = await sendVolunteerInvite(volunteer);
  if (invite.mailError && process.env.NODE_ENV === 'production') {
    return { success: false, status: 502, error: 'Could not re-send the invitation email.' };
  }
  return { success: true, data: { resent: true, ...publicInviteData(invite, volunteer) } };
}

export async function setVolunteerAccountActive(id, active) {
  const volunteer = await Volunteer.findById(id).select('email status');
  if (!volunteer) return { success: false, status: 404, error: 'Volunteer not found' };
  if (volunteer.status !== 'approved') {
    return { success: false, status: 409, error: 'Approve the volunteer before changing account access.' };
  }
  const user = await User.findOne({ email: volunteer.email.trim().toLowerCase(), role: 'volunteer' });
  if (!user) return { success: false, status: 409, error: 'The volunteer account has not been created.' };
  if (user.isActive === active) {
    return { success: true, data: { active, changed: false } };
  }

  user.isActive = active;
  user.mobileSessionVersion = (user.mobileSessionVersion || 0) + 1;
  await user.save();
  return { success: true, data: { active, changed: true } };
}
