import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { ConfigService } from '@nestjs/config';
import { PostType, PostDTO, UserDTO, User } from '@domains';
import { AbstractPostScheduler, ChannelJobData } from "../forwarding-message";
import { Cron, CronExpression } from '@nestjs/schedule';
import axios from 'axios';

@Injectable()
export class BroadcastScheduler extends AbstractPostScheduler {
    protected readonly typePost = PostType.TG;

    constructor(
        protected readonly config: ConfigService,
        @InjectQueue('broadcast') protected readonly queue: Queue
    ) {
        super(config);
    }

    protected filterUsersForPost(users: User[], post: PostDTO): User[] {
        if (post.type === PostType.TG) {
            return users.filter(u => u.tgId);
        }
        return []; 
    }

    protected prepareJobData(post: PostDTO, users: UserDTO[]): ChannelJobData {
        return {
            users,
            text: post.text,
            media: post.media,
            date: post.date,
            type: post.type, // Передаем тип, чтобы сервис знал куда слать
        };
    }

    @Cron(CronExpression.EVERY_5_MINUTES)
    async syncPosts() {
        const tgTypes = [PostType.TG, PostType.TG2, PostType.TG3];
        for (const type of tgTypes) {
            try {
                const response = await axios.get(`${this.config.get<string>('GATE_URL')}/posts`, {
                    params: { page: 1, limit: 9999, type }
                });
                const activePosts = (response.data.items as PostDTO[]).filter(p => p.active);
                for (const post of activePosts) {
                    await this.schedulePost(post);
                }
            } catch (e) {
                this.logger.error(`Sync error for ${type}: ${e.message}`);
            }
        }
    }
}