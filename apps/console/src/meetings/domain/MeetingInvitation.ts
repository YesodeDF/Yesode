export type MeetingType = 'online' | 'in_person';

export interface MeetingInvitationInput {
  clientName: string;
  clientEmail: string;
  ccEmail: string;
  subject: string;
  date: string;
  time: string;
  agenda: string;
  meetingType: MeetingType;
  location: string;
  buttonColor: string;
  accentColor: string;
}

export interface GeneratedMeetingInvitation {
  meetLink: string | null;
  emailSubject: string;
  htmlEmail: string;
  isOnline: boolean;
  ccEmail: string | null;
}

export interface MeetingEmailTemplateCopy {
  subjectPrefix: string;
  headline: string;
  greetingPrefix: string;
  greetingMiddle: string;
  greetingSuffix: string;
  dateLabel: string;
  timeLabel: string;
  locationLabel: string;
  ctaLabel: string;
  agendaLabel: string;
  footerText: string;
  tagline: string;
}

function escapeHtml(raw: string): string {
  return (raw || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeHexColor(raw: string, fallback: string): string {
  const trimmed = (raw || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(trimmed) ? trimmed : fallback;
}

export class MeetingInvitation {
  private static formatDisplayDate(dateString: string): string {
    if (!dateString) return '';
    const [year, month, day] = dateString.split('-');
    return `${day}/${month}/${year}`;
  }

  private static generateMeetLink(): string {
    const chars = 'abcdefghijklmnopqrstuvwxyz';
    const segment = (len: number) =>
      Array.from({ length: len })
        .map(() => chars[Math.floor(Math.random() * chars.length)])
        .join('');
    return `https://meet.google.com/${segment(3)}-${segment(4)}-${segment(3)}`;
  }

  public static build(
    input: MeetingInvitationInput,
    copy: MeetingEmailTemplateCopy
  ): GeneratedMeetingInvitation {
    const isOnline = input.meetingType === 'online';
    const meetLink = isOnline ? MeetingInvitation.generateMeetLink() : null;
    const formattedDate = escapeHtml(MeetingInvitation.formatDisplayDate(input.date));
    const safeSubject = escapeHtml(input.subject);
    const safeClientName = escapeHtml(input.clientName || 'Client');
    const safeTime = escapeHtml(input.time);
    const safeLocation = escapeHtml(input.location);
    const safeButtonColor = sanitizeHexColor(input.buttonColor, '#111827');
    const safeAccentColor = sanitizeHexColor(input.accentColor, '#F59E0B');
    const emailSubject = `${copy.subjectPrefix}: ${input.subject} - Yesode`;
    const formattedAgenda = input.agenda ? escapeHtml(input.agenda).replace(/\n/g, '<br/>') : '';

    const htmlEmail = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; background-color: #f4f4f5; padding: 40px 20px; color: #111827;">
        <div style="max-width: 560px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; padding: 40px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);">
          <div style="display: flex; align-items: center; margin-bottom: 40px;">
            <div style="display: flex; gap: 4px; align-items: center;">
              <div style="width: 16px; height: 16px; border-radius: 100%; background-color: ${safeAccentColor};"></div>
              <div style="width: 16px; height: 16px; border-radius: 100%; background-color: #111827; margin-left: -6px;"></div>
            </div>
            <strong style="font-size: 18px; color: #111827; margin-left: 10px; letter-spacing: -0.5px;">Yesode</strong>
          </div>

          <h1 style="font-size: 32px; font-weight: 800; color: #111827; margin: 0 0 20px 0; line-height: 1.1; letter-spacing: -1px;">
            ${escapeHtml(copy.headline)}
          </h1>

          <p style="font-size: 16px; color: #4b5563; line-height: 1.6; margin-bottom: 24px;">
            ${escapeHtml(copy.greetingPrefix)} <strong>${safeClientName}</strong>! ${escapeHtml(copy.greetingMiddle)} "<strong>${safeSubject}</strong>" ${escapeHtml(copy.greetingSuffix)}
          </p>

          <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 24px; margin-bottom: 30px;">
            <p style="margin: 0 0 12px 0; font-size: 15px; color: #374151;">
              <span style="display: inline-block; width: 24px;">🗓️</span> <strong>${escapeHtml(copy.dateLabel)}:</strong> ${formattedDate}
            </p>
            <p style="margin: 0 0 12px 0; font-size: 15px; color: #374151;">
              <span style="display: inline-block; width: 24px;">⏰</span> <strong>${escapeHtml(copy.timeLabel)}:</strong> ${safeTime}
            </p>
            <p style="margin: 0; font-size: 15px; color: #374151;">
              <span style="display: inline-block; width: 24px;">${isOnline ? '🌐' : '📍'}</span> <strong>${escapeHtml(copy.locationLabel)}:</strong> ${isOnline ? 'Google Meet' : safeLocation}
            </p>
          </div>

          ${
            isOnline
              ? `
          <div style="margin-bottom: 30px;">
            <a href="${meetLink}" style="display: inline-block; background-color: ${safeButtonColor}; color: #ffffff; text-decoration: none; font-weight: 600; padding: 16px 32px; border-radius: 8px; font-size: 16px;">
              ${escapeHtml(copy.ctaLabel)}
            </a>
          </div>
          `
              : ''
          }

          ${
            formattedAgenda
              ? `
          <div style="margin-bottom: 30px;">
            <div style="font-size: 15px; color: #4b5563; line-height: 1.6; margin: 0; background-color: #f0fdf4; border-left: 4px solid #22c55e; padding: 16px;">
              <strong>${copy.agendaLabel}:</strong><br/>
              ${formattedAgenda}
            </div>
          </div>
          `
              : ''
          }

          <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 40px 0 30px 0;" />

          <p style="font-size: 13px; color: #9ca3af; line-height: 1.5; margin: 0;">
            ${copy.footerText}<br/><br/>
            <strong>Yesode</strong> • ${copy.tagline}
          </p>
        </div>
      </div>
    `;

    return {
      meetLink,
      emailSubject,
      htmlEmail,
      isOnline,
      ccEmail: input.ccEmail || null,
    };
  }
}
