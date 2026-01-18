import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { InjectBot } from "nestjs-telegraf";
import { Telegraf } from "telegraf";
import axios from "axios";
import { InputMediaPhoto, InputMediaVideo } from "telegraf/types";
import { AbstractNotificationService, ChannelJobData } from "../forwarding-message";
import { getMediaType } from "@shared";
import { PostType } from "@domains";

@Injectable()
export class BroadcastService extends AbstractNotificationService {
    private readonly logger = new Logger(BroadcastService.name);
    
    // ХАРДКОД ID ваших групп/каналов
    private readonly groupMapping = {
        [PostType.TG2]: '-1001234567890', // Замените на реальный ID группы 2
        [PostType.TG3]: '-1009876543210', // Замените на реальный ID группы 3
    };

    constructor(
        private readonly config: ConfigService,
        @InjectBot('clientBot') private clientBot: Telegraf,
    ) {
        super();
    }

    async send(data: ChannelJobData) {
        const { users, text, media, type } = data;

        // Если это рассылка по клиентам (TG)
        if (type === PostType.TG) {
            for (const user of users) {
                if (user.tgId) {
                    await this.sendToChat(user.tgId, text, media);
                    await new Promise(r => setTimeout(r, 50)); 
                }
            }
        } 
        else if (this.groupMapping[type]) {
            const chatId = this.groupMapping[type];
            await this.sendToChat(chatId, text, media);
        }
    }

    private async sendToChat(chatId: string | number, text: string, media: string[]) {
        try {
            if (!media || media.length === 0) {
                if (text) await this.clientBot.telegram.sendMessage(chatId, text);
                return;
            }

            const visualGroup: (InputMediaPhoto | InputMediaVideo)[] = [];
            const otherFiles: { buffer: Buffer; type: string; url: string }[] = [];

            for (const url of media) {
                try {
                    const response = await axios.get(url, { responseType: 'arraybuffer' });
                    const buffer = Buffer.from(response.data);
                    const type = getMediaType(url);

                    if (type === 'photo' || type === 'video') {
                        visualGroup.push({
                            type: type as 'photo' | 'video',
                            media: { source: buffer },
                        });
                    } else {
                        otherFiles.push({ buffer, type, url });
                    }
                } catch (e) {
                    this.logger.error(`Ошибка загрузки файла ${url}: ${e.message}`);
                }
            }

            let isTextSent = false;

            if (visualGroup.length > 0) {
                if (text) {
                    visualGroup[0].caption = text;
                    isTextSent = true;
                }
                await this.clientBot.telegram.sendMediaGroup(chatId, visualGroup);
            }

            for (const file of otherFiles) {
                const options = { caption: !isTextSent ? text : undefined };
                if (file.type === 'audio') {
                    await this.clientBot.telegram.sendAudio(chatId, { source: file.buffer }, options);
                } else {
                    await this.clientBot.telegram.sendDocument(
                        chatId,
                        { source: file.buffer, filename: file.url.split('/').pop() },
                        options
                    );
                }
                isTextSent = true;
            }

            if (!isTextSent && text) {
                await this.clientBot.telegram.sendMessage(chatId, text);
            }
        } catch (e) {
            this.logger.error(`Ошибка отправки в чат ${chatId}: ${e.message}`);
        }
    }
}