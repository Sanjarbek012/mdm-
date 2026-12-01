import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { rmSync } from 'fs';
import { OwnerGuard, ShopGuard, ShopRequest, SuperAdminGuard } from '../auth/guards';
import { ChangePasswordDto, CreateShopDto, SettingsDto, StaffDto, UpdateShopDto, UpdateStaffDto } from '../devices/dto';
import { StoreService } from '../store/store.service';
import { TelegramService } from '../telegram/telegram.service';
import { ShopsService } from './shops.service';

/** Bosh admin: do'konlarni boshqarish */
@Controller('shops')
@UseGuards(SuperAdminGuard)
export class ShopsController {
  constructor(private readonly shops: ShopsService) {}

  @Get()
  list() {
    return this.shops.list();
  }

  @Post()
  create(@Body() body: CreateShopDto) {
    return this.shops.create(body);
  }

  @Patch(':id')
  update(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateShopDto) {
    return this.shops.update(id, body);
  }

  @Post(':id/regenerate-key')
  @HttpCode(200)
  regenerateKey(@Param('id', ParseUUIDPipe) id: string) {
    return this.shops.regenerateKey(id);
  }

  @Delete(':id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.shops.remove(id);
  }
}

/** Bosh admin: bazaning zaxira nusxasini yuklab olish */
@Controller('admin')
@UseGuards(SuperAdminGuard)
export class AdminController {
  constructor(private readonly store: StoreService) {}

  @Get('backup')
  backup(@Res() res: Response) {
    const file = this.store.backupNow();
    const name = `mdm-zaxira-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sqlite`;
    res.download(file, name, () => rmSync(file, { force: true }));
  }
}

/** Do'konning o'z sozlamalari, sotuvchilari, Telegram */
@Controller('me')
@UseGuards(ShopGuard)
export class MeController {
  constructor(
    private readonly shops: ShopsService,
    private readonly telegram: TelegramService,
  ) {}

  @Get()
  me(@Req() req: ShopRequest) {
    return { ...this.shops.me(req.shopId, req.staffId), telegramBot: this.telegram.botUsername() };
  }

  @Post('password')
  @HttpCode(204)
  async changePassword(@Req() req: ShopRequest, @Body() body: ChangePasswordDto) {
    await this.shops.changeOwnPassword(req.shopId, req.staffId, body.oldPassword, body.newPassword);
  }

  @Patch('settings')
  @UseGuards(OwnerGuard)
  settings(@Req() req: ShopRequest, @Body() body: SettingsDto) {
    return this.shops.updateSettings(req.shopId, body);
  }

  @Get('staff')
  @UseGuards(OwnerGuard)
  staff(@Req() req: ShopRequest) {
    return this.shops.listStaff(req.shopId);
  }

  @Post('staff')
  @UseGuards(OwnerGuard)
  addStaff(@Req() req: ShopRequest, @Body() body: StaffDto) {
    return this.shops.addStaff(req.shopId, body);
  }

  @Patch('staff/:staffId')
  @UseGuards(OwnerGuard)
  updateStaff(@Req() req: ShopRequest, @Param('staffId', ParseUUIDPipe) staffId: string, @Body() body: UpdateStaffDto) {
    return this.shops.updateStaff(req.shopId, staffId, body);
  }

  @Delete('staff/:staffId')
  @UseGuards(OwnerGuard)
  removeStaff(@Req() req: ShopRequest, @Param('staffId', ParseUUIDPipe) staffId: string) {
    return this.shops.removeStaff(req.shopId, staffId);
  }

  @Post('telegram/disconnect')
  @HttpCode(204)
  @UseGuards(OwnerGuard)
  async disconnectTelegram(@Req() req: ShopRequest) {
    await this.shops.setTelegramChat(req.shopId, null);
  }
}
