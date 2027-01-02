import {
  Injectable,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: Transporter | null = null;

  private getTransporter(): Transporter | null {
    const host = process.env.SMTP_HOST?.trim();
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;
    if (!host) return null;

    if (!this.transporter) {
      const port = Number(process.env.SMTP_PORT ?? 587);
      const secure =
        process.env.SMTP_SECURE === 'true' ||
        (process.env.SMTP_SECURE === undefined && port === 465);
      this.transporter = nodemailer.createTransport({
        host,
        port,
        secure,
        ...(user ? { auth: { user, pass: pass ?? '' } } : {}),
        connectionTimeout: 10_000,
        greetingTimeout: 10_000,
        socketTimeout: 15_000,
      });
    }
    return this.transporter;
  }

  async sendOtpEmail(to: string, code: string, locale: 'ar' | 'en' = 'en') {
    const from =
      process.env.SMTP_FROM?.trim() ||
      process.env.SMTP_USER?.trim() ||
      'no-reply@tripi.local';
    const isAr = locale === 'ar';
    const subject = isAr
      ? `رمز التحقق الخاص بك في تريبي: ${code}`
      : `Your Tripi verification code: ${code}`;

    const text = isAr
      ? `رمز الدخول الخاص بك هو: ${code}\nصالح لمدة 10 دقائق. لا تشاركه مع أي شخص.`
      : `Your Tripi verification code is: ${code}\nValid for 10 minutes. Do not share this code with anyone.`;

    const html = `
      <div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:440px;margin:0 auto;padding:24px;border:1px solid #e4e4e7;border-radius:16px;background:#ffffff;color:#09090b;direction:${isAr ? 'rtl' : 'ltr'};">
        <div style="display:inline-block;padding:6px 12px;border-radius:8px;background:#f05a18;color:#ffffff;font-weight:800;font-size:15px;margin-bottom:16px;">Tripi</div>
        <h1 style="margin:0 0 8px;font-size:20px;">${isAr ? 'رمز التحقق للدخول' : 'Sign in to Tripi'}</h1>
        <p style="margin:0 0 20px;color:#52525b;font-size:14px;line-height:1.5;">
          ${isAr ? 'استخدم الرمز التالي لإتمام تسجيل الدخول إلى حسابك.' : 'Enter the verification code below to continue to your account.'}
        </p>
        <div style="padding:16px;border-radius:12px;background:#f4f4f5;text-align:center;font-size:30px;font-weight:800;letter-spacing:8px;font-variant-numeric:tabular-nums;direction:ltr;">
          ${code}
        </div>
        <p style="margin:18px 0 0;color:#71717a;font-size:12px;">
          ${isAr ? 'الرمز صالح لمدة 10 دقائق. إذا لم تطلب هذا الرمز، تجاهل هذه الرسالة.' : 'This code expires in 10 minutes. If you did not request it, you can ignore this email.'}
        </p>
      </div>
    `;

    const transport = this.getTransporter();
    if (!transport) {
      if (process.env.NODE_ENV === 'production') {
        this.logger.error(
          'SMTP_HOST is not configured — OTP email could not be sent.',
        );
        throw new ServiceUnavailableException(
          isAr
            ? 'خدمة إرسال البريد غير مفعلة على الخادم (SMTP_HOST مفقود).'
            : 'Email delivery is not configured on the server (missing SMTP_HOST).',
        );
      }
      this.logger.warn(`[DEV OTP] Email: ${to} | Code: ${code}`);
      return;
    }

    try {
      await transport.sendMail({ from, to, subject, text, html });
    } catch (error) {
      this.logger.error(
        `Failed to send OTP email to ${to}: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        isAr
          ? 'تعذر إرسال رمز التحقق عبر البريد الإلكتروني. تحقق من إعدادات SMTP وحاول لاحقًا.'
          : 'Could not send verification email. Please verify SMTP settings and try again.',
      );
    }
  }
}
