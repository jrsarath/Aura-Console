import { Global, Module } from '@nestjs/common';
import { DownloadsController } from './downloads.controller';
import { DownloadsRepository } from './downloads.repository';
import { DownloadsService } from './downloads.service';

@Global()
@Module({
  controllers: [DownloadsController],
  providers: [DownloadsRepository, DownloadsService],
  exports: [DownloadsRepository, DownloadsService],
})
export class DownloadsModule {}
