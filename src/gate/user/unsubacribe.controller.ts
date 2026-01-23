import { Controller, Get, Query, Res, BadRequestException } from '@nestjs/common';
import { MailService } from './mail.service';
import { Response } from 'express';

export class UnsubscribeController {
    constructor(private readonly mailService: MailService) {}

    @Get('unsubscribe')
    async unsubscribe(
        @Query('email') email: string,
        @Query('token') token: string,
        @Res() res: Response
    ) {
        if (!email || !token) throw new BadRequestException('Missing parameters');

        try {
            await this.mailService.removeUserByEmail(email, token);
            return res.send(`
                <div style="text-align: center; margin-top: 50px; font-family: sans-serif;">
                    <h2>Вы успешно отписаны</h2>
                    <p>Email ${email} больше не получит наших писем.</p>
                </div>
            `);
        } catch (e) {
            return res.status(400).send('Ошибка отписки: неверная ссылка.');
        }
    }
}