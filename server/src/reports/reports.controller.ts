import { Controller, Get, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ShopGuard, ShopRequest } from '../auth/guards';
import { ReportsService } from './reports.service';

const currentMonth = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);

@Controller('reports')
@UseGuards(ShopGuard)
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('summary')
  summary(@Req() req: ShopRequest, @Query('month') month?: string) {
    return this.reports.summary(req.shopId, month || currentMonth());
  }

  @Get('payments.csv')
  payments(@Req() req: ShopRequest, @Res() res: Response, @Query('month') month?: string) {
    const m = month || currentMonth();
    this.send(res, `tolovlar-${m}.csv`, this.reports.paymentsCsv(req.shopId, m));
  }

  @Get('devices.csv')
  devices(@Req() req: ShopRequest, @Res() res: Response) {
    this.send(res, `noutbuklar-${new Date().toISOString().slice(0, 10)}.csv`, this.reports.devicesCsv(req.shopId));
  }

  private send(res: Response, filename: string, body: string) {
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(body);
  }
}
