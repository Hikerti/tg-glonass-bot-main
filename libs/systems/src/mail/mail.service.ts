import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import { PostType } from "@domains";
import { AbstractNotificationService, ChannelJobData } from "../forwarding-message";

@Injectable()
export class MailService extends AbstractNotificationService {
    private transporters: Record<string, nodemailer.Transporter> = {};
    private readonly logger = new Logger(MailService.name);
    private readonly configs = {
        [PostType.MAIL]: { user: 'kz@ostrov59.ru', pass: 'ROk6aJeARaM980lQb5QX', host: 'smtp.mail.ru' },
        [PostType.MAIL2]: { user: 'm.zharovskyh@ostrov59.ru', pass: 'PASSWORD_HERE', host: 'smtp.mail.ru' },
        [PostType.MAIL3]: { user: 'avtolyx18@yandex.ru', pass: 'PASSWORD_HERE', host: 'smtp.yandex.ru' }
    };

    constructor() {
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

    public async send(data: ChannelJobData): Promise<void> {
        const { users, text, media, subject, type } = data;
        const transporter = this.transporters[type];
        const config = this.configs[type];

        if (!transporter) return;

        for (const user of users) {
            if (user.email) {
                try {
                    await transporter.sendMail({
                        from: config.user,
                        to: user.email,
                        subject: subject || 'Рассылка',
                        text,
                        attachments: media.map(url => ({ path: url }))
                    });
                    await new Promise(resolve => setTimeout(resolve, 40));
                } catch (e) {
                    this.logger.error(`Mail error: ${e.message}`);
                }
            }
        }
    }
}