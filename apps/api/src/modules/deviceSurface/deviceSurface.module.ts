import { Module } from '@nestjs/common';
import { DiagnosticsModule } from '@/modules/diagnostics/diagnostics.module';
import { DeviceSurfaceController } from './deviceSurface.controller';

@Module({
  imports: [DiagnosticsModule],
  controllers: [DeviceSurfaceController],
})
export class DeviceSurfaceModule {}
