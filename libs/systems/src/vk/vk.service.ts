import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from "@nestjs/config";
import axios from "axios";
import { ChannelJobData } from "../forwarding-message";
import { VkMediaService } from "./vk-photo.service";
import { PostType } from "@domains";

@Injectable()
export class VkService {
    private readonly logger = new Logger(VkService.name);
    private configs: Record<string, any> = {};

    constructor(private config: ConfigService, private mediaService: VkMediaService) {
        this.configs[PostType.VK] = { token: this.config.get('VK_ACCESS_TOKEN'), groupId: this.config.get('VK_GROUP_ID') };
        this.configs[PostType.VK2] = { token: this.config.get('VK2_ACCESS_TOKEN'), groupId: this.config.get('VK2_GROUP_ID') };
    }

    public async send(data: ChannelJobData) {
        const { token, groupId } = this.configs[data.type];
        if (data.postToMessage) {
            const attachments = data.media?.length 
                ? await this.mediaService.uploadMedia(data.media, token, groupId, 'message') 
                : '';
            for (const user of data.users) {
                if (!user.vkId) continue;
                await axios.post('https://api.vk.com/method/messages.send', null, {
                    params: {
                        access_token: token,
                        v: '5.131',
                        user_id: user.vkId,
                        message: data.text,
                        attachment: attachments,
                        random_id: Date.now() + Math.random(),
                    }
                }).catch(e => this.logger.error(e.message));
                await new Promise(r => setTimeout(r, 40));
            }
        }
    }
}