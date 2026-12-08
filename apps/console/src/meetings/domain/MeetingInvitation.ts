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

export class MeetingSchedule {
  public readonly clientName: string;
  public readonly clientEmail: string;
  public readonly ccEmail: string | null;
  public readonly subject: string;
  public readonly formattedDate: string;
  public readonly time: string;
  public readonly agenda: string;
  public readonly isOnline: boolean;
  public readonly location: string;
  public readonly meetLink: string | null;

  private constructor(props: {
    clientName: string;
    clientEmail: string;
    ccEmail: string | null;
    subject: string;
    formattedDate: string;
    time: string;
    agenda: string;
    isOnline: boolean;
    location: string;
    meetLink: string | null;
  }) {
    this.clientName = props.clientName;
    this.clientEmail = props.clientEmail;
    this.ccEmail = props.ccEmail;
    this.subject = props.subject;
    this.formattedDate = props.formattedDate;
    this.time = props.time;
    this.agenda = props.agenda;
    this.isOnline = props.isOnline;
    this.location = props.location;
    this.meetLink = props.meetLink;
  }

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

  public static create(input: MeetingInvitationInput): MeetingSchedule {
    if (!input.subject?.trim()) {
      throw new Error('Meeting subject is required.');
    }
    const isOnline = input.meetingType === 'online';
    return new MeetingSchedule({
      clientName: input.clientName?.trim() || 'Client',
      clientEmail: input.clientEmail?.trim() || '',
      ccEmail: input.ccEmail?.trim() || null,
      subject: input.subject.trim(),
      formattedDate: MeetingSchedule.formatDisplayDate(input.date),
      time: input.time?.trim() || '',
      agenda: input.agenda?.trim() || '',
      isOnline,
      location: input.location?.trim() || '',
      meetLink: isOnline ? MeetingSchedule.generateMeetLink() : null,
    });
  }
}
