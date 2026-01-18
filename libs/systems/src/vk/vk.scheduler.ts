import { Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { ConfigService } from '@nestjs/config';
import { PostType, PostDTO, UserDTO, User } from '@domains';
import { AbstractPostScheduler, ChannelJobData } from "../forwarding-message";

@Injectable()
export class VkScheduler extends AbstractPostScheduler {
    protected readonly typePost = PostType.VK;

    constructor(
        protected readonly config: ConfigService,
        @InjectQueue('vk') protected readonly queue: Queue
    ) {
        super(config);
    }

    protected filterUsersForPost(users: User[]): User[] {
        return users.filter(u => u.vkId);
    }

    protected prepareJobData(post: PostDTO, users: UserDTO[]): ChannelJobData {
        return {
            users,
            text: post.text,
            media: post.media,
            date: post.date,
            type: post.type,
            postToWall: post.postToWall,
            postToMessage: post.postToMessage,
        };
    }
}