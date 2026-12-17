import { AGENT_CREDENTIAL_STATUSES, AGENT_ID_PATTERN, type AgentCredentialStatus } from '@aura/contracts';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

export class ListAgentCredentialsQueryDto {
  @IsOptional()
  @IsIn(AGENT_CREDENTIAL_STATUSES)
  status?: AgentCredentialStatus;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @IsString()
  @MaxLength(256)
  cursor?: string;
}

export class CreateAgentCredentialDto {
  @IsString()
  @Matches(AGENT_ID_PATTERN, { message: 'agentId must match ^[a-z0-9][a-z0-9._-]{1,63}$' })
  agentId!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(120)
  name!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(36500)
  expiresInDays?: number;
}

export class RotateAgentCredentialDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(36500)
  expiresInDays?: number;
}
