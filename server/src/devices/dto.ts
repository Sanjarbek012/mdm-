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

  @IsOptional()
  @IsBoolean()
  uninstalling?: boolean;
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

// ---------- Do'konlar ----------

export class CreateShopDto {
  @IsString()
  @Length(2, 100)
  name: string;

  @Matches(/^[a-zA-Z0-9_.-]{3,40}$/, { message: "Login 3-40 belgi: lotin harflari, raqam, _ . -" })
  username: string;

  @IsString()
  @Length(8, 200, { message: "Parol kamida 8 belgi bo'lsin" })
  password: string;
}

export class UpdateShopDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @IsOptional()
  @Matches(/^[a-zA-Z0-9_.-]{3,40}$/, { message: "Login 3-40 belgi: lotin harflari, raqam, _ . -" })
  username?: string;

  @IsOptional()
  @IsString()
  @Length(8, 200, { message: "Parol kamida 8 belgi bo'lsin" })
  password?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}

export class ChangePasswordDto {
  @IsString()
  @Length(1, 200)
  oldPassword: string;

  @IsString()
  @Length(8, 200, { message: "Yangi parol kamida 8 belgi bo'lsin" })
  newPassword: string;
}

// ---------- To'lovlar ----------

export class PaymentDto {
  @IsNumber()
  @Min(1)
  amount: number;
}

export class InstallmentDto {
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Sana YYYY-MM-DD formatida bo'lsin" })
  dueDate: string;

  @IsNumber()
  @Min(0)
  amount: number;
}

export class UpdateInstallmentDto {
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/, { message: "Sana YYYY-MM-DD formatida bo'lsin" })
  dueDate?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  amount?: number;
}

export class UninstallDto {
  @IsOptional()
  @IsBoolean()
  cancel?: boolean;
}

// ---------- Do'kon sozlamalari va sotuvchilar ----------

export class SettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contactPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  paymentInfo?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  graceDays?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(14)
  reminderDays?: number;
}

export class StaffDto {
  @IsString()
  @Length(2, 100)
  name: string;

  @Matches(/^[a-zA-Z0-9_.-]{3,40}$/, { message: "Login 3-40 belgi: lotin harflari, raqam, _ . -" })
  username: string;

  @IsString()
  @Length(8, 200, { message: "Parol kamida 8 belgi bo'lsin" })
  password: string;
}

export class UpdateStaffDto {
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @IsOptional()
  @IsString()
  @Length(8, 200, { message: "Parol kamida 8 belgi bo'lsin" })
  password?: string;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
