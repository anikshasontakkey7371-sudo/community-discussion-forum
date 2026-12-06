import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { EMAIL_QUEUE } from '../queue.service';

@Processor(EMAIL_QUEUE)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  async process(job: Job<{ email: string; resetToken: string; resetUrl: string }>) {
    if (job.name === 'password-reset') {
      // In production, integrate SMTP / Resend / SES here.
      this.logger.log(
        `[Password Reset Email Queued] To: ${job.data.email} | Reset URL: ${job.data.resetUrl}`,
      );
    }
  }
}
