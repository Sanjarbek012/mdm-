import { IsBoolean, IsInt, IsNumber, IsOptional, IsString, Length, Matches, Max, MaxLength, Min } from 'class-validator';

export class CustomerDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  customerName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  customerPhone?: string;
}

export class ScheduleDto {
  /** Birinchi to'lov sanasi, masalan 2027-01-02 */
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-MM-DD formatida bo\'lsin' })
  startDate: string;

  @IsInt()
  @Min(1)
  @Max(60)
  months: number;

  @IsNumber()
  @Min(0)
  amount: number;
}

export class PaidDto {
  @IsBoolean()
  paid: boolean;
}

export class RegisterDto {
  @IsString()
  @Length(8, 200)
  enrollKey: string;

  @IsString()
  @Length(1, 100)
  hostname: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  agentVersion?: string;
}

export class HeartbeatDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  hostname?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  agentVersion?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  offlineUnlockedVersion?: number | null;
}

export class LockDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  message?: string;
}

export class RenameDto {
  @IsString()
  @Length(1, 100)
  name: string;
}

export class OfflineCodeDto {
  @IsString()
  @Length(3, 20)
  challenge: string;
}

export class LoginDto {
  @IsString()
  @Length(1, 100)
  username: string;

  @IsString()
  @Length(1, 200)
  password: string;
}
