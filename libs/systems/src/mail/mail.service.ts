import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { PostType } from "@domains";
import { AbstractNotificationService, ChannelJobData } from "../forwarding-message";
import { ConfigService } from '@nestjs/config';
import axios from 'axios';
import * as crypto from 'crypto';

@Injectable()
export class MailService extends AbstractNotificationService {
    private transporters: Record<string, nodemailer.Transporter> = {};
    private readonly logger = new Logger(MailService.name);
    private readonly configs = {
        [PostType.MAIL]: { user: 'ostrovbot@ostrov59.ru', pass: 'ROk6aJeARaM980lQb5QX', host: 'smtp.mail.ru' },
        [PostType.MAIL2]: { user: 'm.zharovskyh@ostrov59.ru', pass: 'PASSWORD_HERE', host: 'smtp.mail.ru' },
        [PostType.MAIL3]: { user: 'avtolyx18@yandex.ru', pass: 'avtknadnbziiesgl', host: 'smtp.yandex.ru' }
    };

    constructor(private readonly config: ConfigService) {
        super();
        for (const [type, config] of Object.entries(this.configs)) {
            this.transporters[type] = nodemailer.createTransport({
                host: config.host,
                port: 465,
                secure: true,
                auth: { user: config.user, pass: config.pass }
            });
        }
    }

    private getUnsubscribeHash(email: string): string {
        const secret = this.config.get('JWT_SECRET') || 'fallback_secret';
        return crypto.createHmac('sha256', secret).update(email).digest('hex').substring(0, 12);
    }

    public async send(data: ChannelJobData): Promise<void> {
        const { users, text, media, subject, type } = data;
        const transporter = this.transporters[type];
        const config = this.configs[type];
        const gateUrl = this.config.get('GATE_URL');

        if (!transporter) return;

        const attachments = await Promise.all(
            (media || []).map(async (url) => {
                try {
                    const res = await axios.get(url, { responseType: 'arraybuffer' });
                    return { filename: url.split('/').pop(), content: Buffer.from(res.data) };
                } catch (e) { return null; }
            })
        );
        const validAttachments = attachments.filter(a => a !== null);

        for (const user of users) {
            if (!user.email) continue;

            const hash = this.getUnsubscribeHash(user.email);
            const unsubscribeUrl = `${gateUrl}/mail-actions/unsubscribe?email=${encodeURIComponent(user.email)}&token=${hash}`;

            try {
                await transporter.sendMail({
                    from: config.user,
                    to: user.email,
                    subject: subject || 'Уведомление',
                    text: `${text}\n\nОтписаться: ${unsubscribeUrl}`,
                    html: `
                        <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
                            <div style="white-space: pre-wrap; margin-bottom: 20px;">${text}</div>
                            <hr style="border: 0; border-top: 1px solid #eee; margin: 20px 0;">
                            <p style="font-size: 12px; color: #999; text-align: center;">
                                Вы получили это письмо, так как подписаны на рассылку.
                                <br><br>
                                <a href="${unsubscribeUrl}" style="color: #ff4444; text-decoration: underline;">Отписаться от рассылки</a>
                            </p>
                        </div>
                    `,
                    headers: { 'List-Unsubscribe': `<${unsubscribeUrl}>` },
                    attachments: validAttachments
                });
                await new Promise(res => setTimeout(res, 100));
            } catch (e) {
                this.logger.error(`Error ${user.email}: ${e.message}`);
            }
        }
    }

    async removeUserByEmail(email: string, token: string) {
        const expectedHash = this.getUnsubscribeHash(email);
        if (token !== expectedHash) {
            throw new Error('Invalid unsubscribe token');
        }

        const gateUrl = this.config.get<string>('GATE_URL');
        try {
            await axios.patch(`${gateUrl}/users/unsubscribe-by-email`, {
                email: email
            });
            this.logger.log(`[Unsubscribe] Пользователь ${email} успешно отписан через Gate`);
        } catch (e) {
            this.logger.error(`[Unsubscribe] Ошибка при обращении к Gate: ${e.message}`);
            throw new Error('Failed to communicate with Gate API');
        }
    }
}