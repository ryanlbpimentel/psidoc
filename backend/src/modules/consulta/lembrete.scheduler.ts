import { Injectable, Logger, type OnApplicationBootstrap, type OnModuleDestroy } from '@nestjs/common'
import { LembreteService } from './lembrete.service'

@Injectable()
export class LembreteScheduler implements OnApplicationBootstrap, OnModuleDestroy {
    private readonly logger = new Logger(LembreteScheduler.name)
    private timer?: ReturnType<typeof setInterval>
    private executando = false

    constructor(private readonly lembretes: LembreteService) { }

    onApplicationBootstrap() {
        this.timer = setInterval(() => void this.processar(), 30_000)
        this.timer.unref()
        void this.processar()
    }

    onModuleDestroy() {
        if (this.timer) clearInterval(this.timer)
    }

    private async processar() {
        if (this.executando) return
        this.executando = true
        try {
            await this.lembretes.processarPendentes()
        } catch {
            this.logger.error('Não foi possível consultar os lembretes pendentes.')
        } finally {
            this.executando = false
        }
    }
}
