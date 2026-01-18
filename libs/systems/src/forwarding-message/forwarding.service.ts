import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PostDTO, UserDTO, UserRole, User, PostType } from '@domains';
import { parseInterval } from '@shared';
import { Queue } from 'bull';
import axios from 'axios';
import { Cron, CronExpression } from '@nestjs/schedule';

export interface ChannelJobData {
    [key: string]: any;
    users: UserDTO[];
    text: string;
    media: string[];
    date: string;
    type: PostType;
}

@Injectable()
export abstract class AbstractPostScheduler implements OnModuleInit {
    protected readonly logger = new Logger(this.constructor.name);
    protected abstract readonly queue: Queue;
    protected abstract readonly typePost: PostType;

    constructor(protected readonly config: ConfigService) {}

    async onModuleInit() {
        await this.syncPosts();
    }

    protected abstract prepareJobData(post: PostDTO, users: UserDTO[]): ChannelJobData;
    
    protected abstract filterUsersForPost(users: User[], post: PostDTO): User[];

    @Cron(CronExpression.EVERY_5_MINUTES)
    async syncPosts() {
        try {
            const response = await axios.get(`${this.config.get<string>('GATE_URL')}/posts`, {
                params: { page: 1, limit: 999999, type: this.typePost }
            });
            const dbPosts: PostDTO[] = response.data.items || [];
            const activeDbPosts = dbPosts.filter(p => p.active);
            const currentJobs = await this.queue.getRepeatableJobs();

            for (const job of currentJobs) {
                const stillActive = activeDbPosts.find(p => p.id === job.id);
                if (!stillActive || parseInterval(stillActive.interval) !== job.every) {
                    await this.queue.removeRepeatableByKey(job.key);
                }
            }

            for (const post of activeDbPosts) {
                const intervalMs = parseInterval(post.interval);
                const existingJob = currentJobs.find(j => j.id === post.id && Number(j.every) === intervalMs);
                if (!existingJob) await this.schedulePost(post);
            }
        } catch (e) {
            this.logger.error(`Sync error: ${e.message}`);
        }
    }

    async schedulePost(post: PostDTO) {
        try {
            const intervalMs = parseInterval(post.interval);
            const responseUser = await axios.get(`${this.config.get<string>('GATE_URL')}/users`, {
                params: { page: 1, limit: 999999, role: UserRole.CLIENT }
            });

            const userEntities = responseUser.data.items as User[];
            if (!userEntities?.length) return;

            const filteredUsers = this.filterUsersForPost(userEntities, post);
            if (!filteredUsers.length) return;

            const users: UserDTO[] = filteredUsers.map(UserDTO.fromModel);
            const jobData = this.prepareJobData(post, users);

            await this.queue.add(jobData, {
                repeat: { every: intervalMs },
                jobId: post.id,
                removeOnComplete: true,
                removeOnFail: true,
            });
        } catch (e) {
            this.logger.error(`Schedule error for ${post.id}: ${e.message}`);
        }
    }
}