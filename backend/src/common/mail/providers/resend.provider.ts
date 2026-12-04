import { Injectable } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { MailProvider, TemplateEmail } from '../mail.interface'
import { renderizarTemplateEmail } from '../templates'

@Injectable()
export class ResendProvider extends MailProvider {
    constructor(private readonly config: ConfigService) {
        super()
    }

    async enviarEmail(para: string, assunto: string, template: TemplateEmail, contexto: Record<string, unknown>): Promise<void> {
        const apiKey = this.config.get<string>('RESEND_API_KEY')?.trim()
        const remetente = this.config.get<string>('RESEND_FROM_EMAIL')?.trim()
        if (!apiKey || !remetente) throw new Error('Configure RESEND_API_KEY e RESEND_FROM_EMAIL para enviar e-mails pelo Resend.')

        const resposta = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
                Authorization: `Bearer ${apiKey}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                from: remetente,
                to: [para],
                subject: assunto,
                html: renderizarTemplateEmail(template, contexto),
            }),
            signal: AbortSignal.timeout(10_000),
        })
        await resposta.body?.cancel()
        if (!resposta.ok) throw new Error(`Falha ao enviar e-mail pelo Resend (HTTP ${resposta.status}).`)
    }
}
