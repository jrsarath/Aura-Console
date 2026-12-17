import { Module } from '@nestjs/common';
import { DeviceSurfaceController } from './device-surface.controller';

@Module({
  controllers: [DeviceSurfaceController],
})
export class DeviceSurfaceModule {}
