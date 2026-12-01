import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AdminGuard } from '../auth/guards';
import { DevicesService } from './devices.service';
import { CustomerDto, LockDto, OfflineCodeDto, PaidDto, RenameDto, ScheduleDto } from './dto';

@Controller()
@UseGuards(AdminGuard)
export class DevicesController {
  constructor(
    private readonly devices: DevicesService,
    private readonly config: ConfigService,
  ) {}

  /** "Noutbuk qo'shish" oynasi uchun */
  @Get('settings')
  settings() {
    return { enrollKey: this.config.get<string>('ENROLL_KEY') };
  }

  @Get('devices')
  list() {
    return this.devices.list();
  }

  @Get('events')
  events() {
    return this.devices.events(100);
  }

  @Post('devices/:id/lock')
  @HttpCode(200)
  lock(@Param('id', ParseUUIDPipe) id: string, @Body() body: LockDto) {
    return this.devices.lock(id, body.message);
  }

  @Post('devices/:id/unlock')
  @HttpCode(200)
  unlock(@Param('id', ParseUUIDPipe) id: string) {
    return this.devices.unlock(id);
  }

  @Patch('devices/:id')
  rename(@Param('id', ParseUUIDPipe) id: string, @Body() body: RenameDto) {
    return this.devices.rename(id, body.name);
  }

  @Post('devices/:id/offline-code')
  @HttpCode(200)
  offlineCode(@Param('id', ParseUUIDPipe) id: string, @Body() body: OfflineCodeDto) {
    return this.devices.offlineCode(id, body.challenge);
  }

  @Delete('devices/:id')
  @HttpCode(204)
  async remove(@Param('id', ParseUUIDPipe) id: string) {
    await this.devices.remove(id);
  }

  // ---------- Mijoz va to'lovlar ----------

  @Patch('devices/:id/customer')
  customer(@Param('id', ParseUUIDPipe) id: string, @Body() body: CustomerDto) {
    return this.devices.updateCustomer(id, body);
  }

  @Put('devices/:id/schedule')
  createSchedule(@Param('id', ParseUUIDPipe) id: string, @Body() body: ScheduleDto) {
    return this.devices.createSchedule(id, body);
  }

  @Delete('devices/:id/schedule')
  deleteSchedule(@Param('id', ParseUUIDPipe) id: string) {
    return this.devices.deleteSchedule(id);
  }

  @Patch('devices/:id/installments/:instId')
  setPaid(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('instId', ParseUUIDPipe) instId: string,
    @Body() body: PaidDto,
  ) {
    return this.devices.setPaid(id, instId, body.paid);
  }
}
