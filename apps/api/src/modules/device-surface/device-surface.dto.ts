import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class OtaResultStubDto {
  @IsString()
  @MaxLength(64)
  publicDeviceId!: string;

  @IsIn(['downloaded', 'success', 'failure'])
  result!: 'downloaded' | 'success' | 'failure';

  @IsOptional()
  @IsString()
  @MaxLength(64)
  runningVersion?: string;
}
