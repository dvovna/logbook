import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, Transporter } from 'nodemailer';
import EnvironmentVariable from '@common/enums/environment-variable.enum';

export interface IMail {
  to: string;
  subject: string;
  text: string;
}

const TIMEOUT_MS = 10_000;

// The server's way to send email (SMTP_URL, MAIL_FROM), for people whose
// workspace has no Slack.
@Injectable()
export class MailService {
  private transport: Transporter | null = null;

  public constructor(private readonly config: ConfigService) {}

  public get enabled(): boolean {
    return !!this.url && !!this.from;
  }

  public async send({ to, subject, text }: IMail): Promise<void> {
    this.transport ??= createTransport(this.url!, {
      connectionTimeout: TIMEOUT_MS,
      greetingTimeout: TIMEOUT_MS,
      socketTimeout: TIMEOUT_MS,
    } as object);

    await this.transport.sendMail({
      from: this.from,
      // An object, not text: an address of ours can't name several people.
      to: { name: '', address: to },
      subject,
      text,
      headers: { 'Auto-Submitted': 'auto-generated' },
    });
  }

  private get url() {
    return this.config.get<string>(EnvironmentVariable.SmtpUrl);
  }

  private get from() {
    return this.config.get<string>(EnvironmentVariable.MailFrom);
  }
}
