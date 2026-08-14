import { Body, Controller, Get, Headers, Param, Post, Query, UseGuards } from '@nestjs/common';
import { IsArray, IsEnum, IsInt, IsOptional, IsString, IsUUID, Max, Min, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { CurrentUser, type AuthUser, JwtGuard } from '../common/auth.js';
import { BookingsService } from './bookings.service.js';
class TravelerDto { @IsOptional() @IsString() firstName?: string; @IsOptional() @IsString() lastName?: string; @IsOptional() @IsEnum(['ADULT','CHILD','INFANT']) passengerType?: 'ADULT'|'CHILD'|'INFANT'; }
class CreateBookingDto { @IsUUID() tripId!: string; @IsEnum(['CASH', 'BANK_TRANSFER', 'PAYMENT_PROOF']) paymentMethod!: 'CASH'|'BANK_TRANSFER'|'PAYMENT_PROOF'; @IsArray() @ValidateNested({ each: true }) @Type(() => TravelerDto) travelers!: TravelerDto[]; }
class ReviewDto { @IsInt() @Min(1) @Max(5) tripRating!: number; @IsInt() @Min(1) @Max(5) agencyRating!: number; @IsOptional() @IsString() tripComment?: string; @IsOptional() @IsString() agencyComment?: string; }
@Controller('customer/bookings') @UseGuards(JwtGuard)
export class BookingsController {
  constructor(private readonly bookings: BookingsService) {}
  @Post() create(@CurrentUser() user: AuthUser, @Headers('idempotency-key') key: string | undefined, @Body() dto: CreateBookingDto) { return this.bookings.create(user.sub, key, dto); }
  // Keep the original array response for already-released mobile builds.
  @Get() list(@CurrentUser() user: AuthUser) { return this.bookings.legacyList(user.sub); }
  @Get('feed') feed(@CurrentUser() user: AuthUser, @Query('page') page = '1', @Query('pageSize') pageSize = '20', @Query('scope') scope?: 'current'|'history'|'all', @Query('status') status?: string, @Query('destinationCity') destinationCity?: string) { return this.bookings.list(user.sub, { page, pageSize, scope, status, destinationCity }); }
  @Get(':id') get(@CurrentUser() user: AuthUser, @Param('id') id: string) { return this.bookings.get(user.sub, id); }
  @Post(':id/cancel') cancel(@CurrentUser() user: AuthUser, @Param('id') id: string) { return this.bookings.cancel(user.sub, id); }
  @Post(':id/reviews') review(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ReviewDto) { return this.bookings.review(user.sub, id, dto); }
}
