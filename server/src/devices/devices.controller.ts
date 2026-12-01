import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { OwnerGuard, ShopGuard, ShopRequest } from '../auth/guards';
import { DevicesService } from './devices.service';
import {
  CustomerDto,
  InstallmentDto,
  LockDto,
  OfflineCodeDto,
  PaymentDto,
  RenameDto,
  ScheduleDto,
  UninstallDto,
  UpdateInstallmentDto,
} from './dto';

const Id = () => Param('id', ParseUUIDPipe);
const InstId = () => Param('instId', ParseUUIDPipe);

/**
 * Do'kon paneli: hamma amallar faqat shu do'konning noutbuklari bilan.
 * Sotuvchi: ko'radi, mijozni tahrirlaydi, to'lov qabul qiladi.
 * Do'kon egasi (OwnerGuard): bloklash, ochish, jadval, o'chirish va h.k.
 */
@Controller('devices')
@UseGuards(ShopGuard)
export class DevicesController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  list(@Req() req: ShopRequest) {
    return this.devices.list(req.shopId);
  }

  // ---------- Faqat do'kon egasi ----------

  @Post(':id/lock')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  lock(@Req() req: ShopRequest, @Id() id: string, @Body() body: LockDto) {
    return this.devices.lock(req.shopId, id, body.message, req.actor);
  }

  @Post(':id/unlock')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  unlock(@Req() req: ShopRequest, @Id() id: string) {
    return this.devices.unlock(req.shopId, id, req.actor);
  }

  @Patch(':id')
  @UseGuards(OwnerGuard)
  rename(@Req() req: ShopRequest, @Id() id: string, @Body() body: RenameDto) {
    return this.devices.rename(req.shopId, id, body.name, req.actor);
  }

  @Post(':id/offline-code')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  offlineCode(@Req() req: ShopRequest, @Id() id: string, @Body() body: OfflineCodeDto) {
    return this.devices.offlineCode(req.shopId, id, body.challenge, req.actor);
  }

  @Delete(':id')
  @HttpCode(204)
  @UseGuards(OwnerGuard)
  async remove(@Req() req: ShopRequest, @Id() id: string) {
    await this.devices.remove(req.shopId, id, req.actor);
  }

  /** To'lov yopildi — agentni noutbukdan masofadan olib tashlash (cancel: true — bekor qilish) */
  @Post(':id/uninstall')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  uninstall(@Req() req: ShopRequest, @Id() id: string, @Body() body: UninstallDto) {
    return this.devices.requestUninstall(req.shopId, id, !!body.cancel, req.actor);
  }

  @Put(':id/schedule')
  @UseGuards(OwnerGuard)
  createSchedule(@Req() req: ShopRequest, @Id() id: string, @Body() body: ScheduleDto) {
    return this.devices.createSchedule(req.shopId, id, body, req.actor);
  }

  @Delete(':id/schedule')
  @UseGuards(OwnerGuard)
  deleteSchedule(@Req() req: ShopRequest, @Id() id: string) {
    return this.devices.deleteSchedule(req.shopId, id, req.actor);
  }

  @Post(':id/installments')
  @UseGuards(OwnerGuard)
  addInstallment(@Req() req: ShopRequest, @Id() id: string, @Body() body: InstallmentDto) {
    return this.devices.addInstallment(req.shopId, id, body, req.actor);
  }

  @Patch(':id/installments/:instId')
  @UseGuards(OwnerGuard)
  updateInstallment(@Req() req: ShopRequest, @Id() id: string, @InstId() instId: string, @Body() body: UpdateInstallmentDto) {
    return this.devices.updateInstallment(req.shopId, id, instId, body, req.actor);
  }

  @Delete(':id/installments/:instId')
  @UseGuards(OwnerGuard)
  deleteInstallment(@Req() req: ShopRequest, @Id() id: string, @InstId() instId: string) {
    return this.devices.deleteInstallment(req.shopId, id, instId, req.actor);
  }

  /** Qabul qilingan to'lovni bekor qilish — faqat egasi (sotuvchi xatosini tuzatish uchun) */
  @Post(':id/installments/:instId/cancel')
  @HttpCode(200)
  @UseGuards(OwnerGuard)
  cancelPayment(@Req() req: ShopRequest, @Id() id: string, @InstId() instId: string) {
    return this.devices.setPaid(req.shopId, id, instId, false, req.actor);
  }

  // ---------- Sotuvchi ham qila oladi ----------

  @Patch(':id/customer')
  customer(@Req() req: ShopRequest, @Id() id: string, @Body() body: CustomerDto) {
    return this.devices.updateCustomer(req.shopId, id, body, req.actor);
  }

  /** To'lov qabul qilish (qisman ham bo'lishi mumkin) */
  @Post(':id/installments/:instId/payments')
  @HttpCode(200)
  pay(@Req() req: ShopRequest, @Id() id: string, @InstId() instId: string, @Body() body: PaymentDto) {
    return this.devices.recordPayment(req.shopId, id, instId, body.amount, req.actor);
  }

  /** "To'landi" — oyning qoldig'ini to'liq to'lash */
  @Post(':id/installments/:instId/pay-full')
  @HttpCode(200)
  payFull(@Req() req: ShopRequest, @Id() id: string, @InstId() instId: string) {
    return this.devices.setPaid(req.shopId, id, instId, true, req.actor);
  }
}

/** Hodisalar tarixi */
@Controller('events')
@UseGuards(ShopGuard)
export class EventsController {
  constructor(private readonly devices: DevicesService) {}

  @Get()
  events(@Req() req: ShopRequest) {
    return this.devices.events(req.shopId, 100);
  }
}
