import { IMail, MailService } from 'src/mail/mail.service';

type PublicMethods<T> = Pick<T, keyof T>;

// Keeps what would be sent. Off until a test turns it on.
export class FakeMailService implements PublicMethods<MailService> {
  public enabled = false;

  public readonly sent: IMail[] = [];

  public send(mail: IMail): Promise<void> {
    this.sent.push(mail);

    return Promise.resolve();
  }

  public to(address: string) {
    return this.sent.filter(({ to }) => to === address);
  }
}
