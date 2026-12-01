"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UpdateStaffDto = exports.StaffDto = exports.SettingsDto = exports.UninstallDto = exports.UpdateInstallmentDto = exports.InstallmentDto = exports.PaymentDto = exports.ChangePasswordDto = exports.UpdateShopDto = exports.CreateShopDto = exports.LoginDto = exports.OfflineCodeDto = exports.RenameDto = exports.LockDto = exports.HeartbeatDto = exports.RegisterDto = exports.PaidDto = exports.ScheduleDto = exports.CustomerDto = void 0;
const class_validator_1 = require("class-validator");
class CustomerDto {
    customerName;
    customerPhone;
}
exports.CustomerDto = CustomerDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], CustomerDto.prototype, "customerName", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(30),
    __metadata("design:type", String)
], CustomerDto.prototype, "customerPhone", void 0);
class ScheduleDto {
    startDate;
    months;
    amount;
}
exports.ScheduleDto = ScheduleDto;
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/, { message: 'Sana YYYY-MM-DD formatida bo\'lsin' }),
    __metadata("design:type", String)
], ScheduleDto.prototype, "startDate", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    (0, class_validator_1.Max)(60),
    __metadata("design:type", Number)
], ScheduleDto.prototype, "months", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], ScheduleDto.prototype, "amount", void 0);
class PaidDto {
    paid;
}
exports.PaidDto = PaidDto;
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PaidDto.prototype, "paid", void 0);
class RegisterDto {
    enrollKey;
    hostname;
    username;
    agentVersion;
}
exports.RegisterDto = RegisterDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 200),
    __metadata("design:type", String)
], RegisterDto.prototype, "enrollKey", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], RegisterDto.prototype, "hostname", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], RegisterDto.prototype, "username", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(30),
    __metadata("design:type", String)
], RegisterDto.prototype, "agentVersion", void 0);
class HeartbeatDto {
    hostname;
    username;
    agentVersion;
    offlineUnlockedVersion;
    uninstalling;
}
exports.HeartbeatDto = HeartbeatDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "hostname", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "username", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(30),
    __metadata("design:type", String)
], HeartbeatDto.prototype, "agentVersion", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Object)
], HeartbeatDto.prototype, "offlineUnlockedVersion", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], HeartbeatDto.prototype, "uninstalling", void 0);
class LockDto {
    message;
}
exports.LockDto = LockDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(500),
    __metadata("design:type", String)
], LockDto.prototype, "message", void 0);
class RenameDto {
    name;
}
exports.RenameDto = RenameDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], RenameDto.prototype, "name", void 0);
class OfflineCodeDto {
    challenge;
}
exports.OfflineCodeDto = OfflineCodeDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 20),
    __metadata("design:type", String)
], OfflineCodeDto.prototype, "challenge", void 0);
class LoginDto {
    username;
    password;
}
exports.LoginDto = LoginDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 100),
    __metadata("design:type", String)
], LoginDto.prototype, "username", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], LoginDto.prototype, "password", void 0);
class CreateShopDto {
    name;
    username;
    password;
}
exports.CreateShopDto = CreateShopDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100),
    __metadata("design:type", String)
], CreateShopDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9_.-]{3,40}$/, { message: "Login 3-40 belgi: lotin harflari, raqam, _ . -" }),
    __metadata("design:type", String)
], CreateShopDto.prototype, "username", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 200, { message: "Parol kamida 8 belgi bo'lsin" }),
    __metadata("design:type", String)
], CreateShopDto.prototype, "password", void 0);
class UpdateShopDto {
    name;
    username;
    password;
    active;
}
exports.UpdateShopDto = UpdateShopDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100),
    __metadata("design:type", String)
], UpdateShopDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9_.-]{3,40}$/, { message: "Login 3-40 belgi: lotin harflari, raqam, _ . -" }),
    __metadata("design:type", String)
], UpdateShopDto.prototype, "username", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 200, { message: "Parol kamida 8 belgi bo'lsin" }),
    __metadata("design:type", String)
], UpdateShopDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateShopDto.prototype, "active", void 0);
class ChangePasswordDto {
    oldPassword;
    newPassword;
}
exports.ChangePasswordDto = ChangePasswordDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], ChangePasswordDto.prototype, "oldPassword", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 200, { message: "Yangi parol kamida 8 belgi bo'lsin" }),
    __metadata("design:type", String)
], ChangePasswordDto.prototype, "newPassword", void 0);
class PaymentDto {
    amount;
}
exports.PaymentDto = PaymentDto;
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], PaymentDto.prototype, "amount", void 0);
class InstallmentDto {
    dueDate;
    amount;
}
exports.InstallmentDto = InstallmentDto;
__decorate([
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/, { message: "Sana YYYY-MM-DD formatida bo'lsin" }),
    __metadata("design:type", String)
], InstallmentDto.prototype, "dueDate", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], InstallmentDto.prototype, "amount", void 0);
class UpdateInstallmentDto {
    dueDate;
    amount;
}
exports.UpdateInstallmentDto = UpdateInstallmentDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.Matches)(/^\d{4}-\d{2}-\d{2}$/, { message: "Sana YYYY-MM-DD formatida bo'lsin" }),
    __metadata("design:type", String)
], UpdateInstallmentDto.prototype, "dueDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], UpdateInstallmentDto.prototype, "amount", void 0);
class UninstallDto {
    cancel;
}
exports.UninstallDto = UninstallDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UninstallDto.prototype, "cancel", void 0);
class SettingsDto {
    contactPhone;
    paymentInfo;
    graceDays;
    reminderDays;
}
exports.SettingsDto = SettingsDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], SettingsDto.prototype, "contactPhone", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(300),
    __metadata("design:type", String)
], SettingsDto.prototype, "paymentInfo", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(30),
    __metadata("design:type", Number)
], SettingsDto.prototype, "graceDays", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(14),
    __metadata("design:type", Number)
], SettingsDto.prototype, "reminderDays", void 0);
class StaffDto {
    name;
    username;
    password;
}
exports.StaffDto = StaffDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100),
    __metadata("design:type", String)
], StaffDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.Matches)(/^[a-zA-Z0-9_.-]{3,40}$/, { message: "Login 3-40 belgi: lotin harflari, raqam, _ . -" }),
    __metadata("design:type", String)
], StaffDto.prototype, "username", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 200, { message: "Parol kamida 8 belgi bo'lsin" }),
    __metadata("design:type", String)
], StaffDto.prototype, "password", void 0);
class UpdateStaffDto {
    name;
    password;
    active;
}
exports.UpdateStaffDto = UpdateStaffDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(2, 100),
    __metadata("design:type", String)
], UpdateStaffDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(8, 200, { message: "Parol kamida 8 belgi bo'lsin" }),
    __metadata("design:type", String)
], UpdateStaffDto.prototype, "password", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], UpdateStaffDto.prototype, "active", void 0);
//# sourceMappingURL=dto.js.map