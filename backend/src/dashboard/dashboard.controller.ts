import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CurrentUser, type AuthUser, JwtGuard } from '../common/auth.js';
import { CreditService } from '../credit/credit.service.js';
import { TicketsService } from '../tickets/tickets.service.js';
import { DashboardService } from './dashboard.service.js';

class CreateOrganizerDto {
  @IsString() @MinLength(2) name!: string;
  @IsString() @MinLength(2) slug!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() city?: string;
  @IsString() ownerFirstName!: string;
  @IsString() ownerLastName!: string;
  @IsEmail() ownerEmail!: string;
  @IsString() @MinLength(10) ownerPassword!: string;
  @IsOptional() @IsNumber() creditBalance?: number;
  @IsOptional() @IsNumber() @Min(0) creditPerValidatedSeat?: number;
  @IsOptional() @IsBoolean() creditExempt?: boolean;
  @IsOptional() @IsBoolean() allowNegativeCredit?: boolean;
}
class UpdateOrganizerDto {
  @IsOptional() @IsString() @MinLength(2) name?: string;
  @IsOptional() @IsEmail() email?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsNumber() @Min(0) @Max(100) commissionRate?: number;
}
class UpdateAgencyLocationDto {
  @IsString() agencyWilaya!: string;
  @IsString() agencyCity!: string;
  @IsString() agencyAddress!: string;
  @IsNumber() @Min(-90) @Max(90) agencyLatitude!: number;
  @IsNumber() @Min(-180) @Max(180) agencyLongitude!: number;
  @IsOptional() @IsNumber() @Min(1) @Max(168) reservationDecisionHours?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(20) maxTravelersPerBooking?: number;
}
class CreateCatalogDto {
  @IsString() @MinLength(2) slug!: string;
  @IsString() @MinLength(1) nameAr!: string;
  @IsString() @MinLength(1) nameEn!: string;
  @IsOptional() @IsString() icon?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() stateOrProvince?: string;
}
class UpdateCatalogDto {
  @IsOptional() @IsString() @MinLength(2) slug?: string;
  @IsOptional() @IsString() @MinLength(1) nameAr?: string;
  @IsOptional() @IsString() @MinLength(1) nameEn?: string;
  @IsOptional() @IsString() city?: string;
  @IsOptional() @IsString() stateOrProvince?: string;
  @IsOptional() @IsString() icon?: string;
}
class CreateTripDto {
  @IsString() titleAr!: string;
  @IsString() titleEn!: string;
  @IsString() descriptionAr!: string;
  @IsString() descriptionEn!: string;
  @IsString() slug!: string;
  @IsString() departureWilaya!: string;
  @IsString() departureCity!: string;
  @IsString() destinationWilaya!: string;
  @IsString() destinationCity!: string;
  @IsString() departureAddress!: string;
  @IsNumber() @Min(-90) @Max(90) departureLatitude!: number;
  @IsNumber() @Min(-180) @Max(180) departureLongitude!: number;
  @IsOptional() @IsString() departureInstructions?: string;
  @IsString() departureDate!: string;
  @IsString() departureTime!: string;
  @IsNumber() @Min(1) @Max(365) durationDays!: number;
  @IsNumber() @Min(0) @Max(364) durationNights!: number;
  @IsString() bookingDeadline!: string;
  @IsNumber() @Min(0) pricePerPerson!: number;
  @IsOptional() @IsNumber() @Min(0) childPrice?: number;
  @IsOptional() @IsNumber() @Min(0) infantPrice?: number;
  @IsOptional() @IsBoolean() infantOccupiesSeat?: boolean;
  @IsNumber() @Min(1) totalSeats!: number;
  @IsOptional() @IsBoolean() isFamilyOnly?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) includedItems?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) excludedItems?: string[];
  @IsOptional() @IsString() organizerId?: string;
}
class UpdateTripDto {
  @IsOptional() @IsString() titleAr?: string;
  @IsOptional() @IsString() titleEn?: string;
  @IsOptional() @IsString() descriptionAr?: string;
  @IsOptional() @IsString() descriptionEn?: string;
  @IsOptional() @IsString() departureWilaya?: string;
  @IsOptional() @IsString() departureCity?: string;
  @IsOptional() @IsString() destinationWilaya?: string;
  @IsOptional() @IsString() destinationCity?: string;
  @IsOptional() @IsString() departureAddress?: string;
  @IsOptional() @IsNumber() @Min(-90) @Max(90) departureLatitude?: number;
  @IsOptional() @IsNumber() @Min(-180) @Max(180) departureLongitude?: number;
  @IsOptional() @IsString() departureInstructions?: string;
  @IsOptional() @IsString() departureDate?: string;
  @IsOptional() @IsString() departureTime?: string;
  @IsOptional() @IsNumber() @Min(1) @Max(365) durationDays?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(364) durationNights?: number;
  @IsOptional() @IsString() bookingDeadline?: string;
  @IsOptional() @IsNumber() @Min(0) pricePerPerson?: number;
  @IsOptional() @IsNumber() @Min(0) childPrice?: number;
  @IsOptional() @IsNumber() @Min(0) infantPrice?: number;
  @IsOptional() @IsBoolean() infantOccupiesSeat?: boolean;
  @IsOptional() @IsNumber() @Min(1) totalSeats?: number;
  @IsOptional() @IsBoolean() isFamilyOnly?: boolean;
  @IsOptional() @IsArray() @IsString({ each: true }) includedItems?: string[];
  @IsOptional() @IsArray() @IsString({ each: true }) excludedItems?: string[];
}
class ManagedTravelerDto {
  @IsOptional() @IsString() firstName?: string;
  @IsOptional() @IsString() lastName?: string;
  @IsOptional() @IsString() phone?: string;
  @IsOptional() @IsEnum(['ADULT', 'CHILD', 'INFANT']) passengerType?: 'ADULT' | 'CHILD' | 'INFANT';
}
class CreateManagedBookingDto {
  @IsOptional() @IsEmail() customerEmail?: string;
  @IsOptional() @IsString() manualCustomerName?: string;
  @IsOptional() @IsString() manualCustomerPhone?: string;
  @IsString() tripId!: string;
  @IsNumber() @Min(1) seatCount!: number;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ManagedTravelerDto)
  travelers!: ManagedTravelerDto[];
  @IsEnum(['CASH', 'BANK_TRANSFER', 'PAYMENT_PROOF']) paymentMethod!:
    | 'CASH'
    | 'BANK_TRANSFER'
    | 'PAYMENT_PROOF';
  @IsOptional() @IsBoolean() deductCredit?: boolean;
  @IsOptional() @IsString() notes?: string;
}
class UpdateBookingDto {
  @IsOptional() @IsNumber() @Min(1) seatCount?: number;
  @IsOptional() @IsString() organizerNotes?: string;
  @IsOptional()
  @IsEnum([
    'PENDING_APPROVAL',
    'APPROVED',
    'REJECTED',
    'PENDING_PAYMENT',
    'PAYMENT_REVIEW',
    'CONFIRMED',
    'CANCELLED_BY_ORGANIZER',
    'COMPLETED',
  ])
  status?:
    | 'PENDING_APPROVAL'
    | 'APPROVED'
    | 'REJECTED'
    | 'PENDING_PAYMENT'
    | 'PAYMENT_REVIEW'
    | 'CONFIRMED'
    | 'CANCELLED_BY_ORGANIZER'
    | 'COMPLETED';
}
class BookingDecisionDto {
  @IsEnum(['ACCEPT', 'REJECT']) decision!: 'ACCEPT' | 'REJECT';
  @IsOptional() @IsString() reason?: string;
}
class ExtendDeadlineDto {
  @IsNumber() @Min(1) @Max(168) hours!: number;
  @IsOptional() @IsString() reason?: string;
}
class ManagedTravelerInputDto extends ManagedTravelerDto {}
class VerificationDto {
  @IsBoolean() verified!: boolean;
  @IsOptional() @IsString() notes?: string;
}
class CreateMemberDto {
  @IsEmail() email!: string;
  @IsString() @MinLength(10) password!: string;
  @IsString() firstName!: string;
  @IsString() lastName!: string;
}
class StatusDto {
  @IsString() status!: string;
  @IsOptional() @IsString() reason?: string;
}
class CommissionDto {
  @IsNumber() @Min(0) @Max(100) commissionRate!: number;
}
class ComplaintDto {
  @IsString() @MinLength(2) subject!: string;
  @IsString() @MinLength(2) description!: string;
  @IsOptional() @IsString() organizerId?: string;
  @IsOptional() @IsString() bookingId?: string;
}
class CreditTopUpDto {
  @IsNumber() amount!: number;
  @IsOptional() @IsString() note?: string;
}
class CreditSettingsDto {
  @IsOptional() @IsNumber() @Min(0) creditPerValidatedSeat?: number;
  @IsOptional() @IsBoolean() creditExempt?: boolean;
  @IsOptional() @IsBoolean() allowNegativeCredit?: boolean;
}
class UpdateAgencyProfileDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(120) name?: string;
  @IsOptional() @IsString() @MaxLength(600) description?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsString() @MaxLength(80) city?: string;
  @IsOptional() @IsString() @MaxLength(80) agencyWilaya?: string;
  @IsOptional() @IsString() @MaxLength(80) agencyCity?: string;
  @IsOptional() @IsString() @MaxLength(800) cancellationPolicy?: string;
}
class RequestEmailOtpDto {
  @IsEmail() newEmail!: string;
}
class ConfirmEmailOtpDto {
  @IsEmail() newEmail!: string;
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits.' }) code!: string;
}
class CreateTicketDto {
  @IsString() @MinLength(3) @MaxLength(160) subject!: string;
  @IsOptional()
  @IsEnum([
    'ACCOUNT_VALIDATION',
    'CREDIT_TOP_UP',
    'TECHNICAL',
    'BOOKING_ISSUE',
    'OTHER',
  ])
  category?:
    | 'ACCOUNT_VALIDATION'
    | 'CREDIT_TOP_UP'
    | 'TECHNICAL'
    | 'BOOKING_ISSUE'
    | 'OTHER';
  @IsOptional()
  @IsEnum(['LOW', 'NORMAL', 'HIGH', 'URGENT'])
  priority?: 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';
  @IsString() @MinLength(3) @MaxLength(4000) message!: string;
}
class ReplyTicketDto {
  @IsString() @MinLength(1) @MaxLength(4000) body!: string;
}
class UpdateTicketStatusDto {
  @IsEnum(['OPEN', 'IN_PROGRESS', 'WAITING_ON_AGENCY', 'RESOLVED', 'CLOSED'])
  status!: 'OPEN' | 'IN_PROGRESS' | 'WAITING_ON_AGENCY' | 'RESOLVED' | 'CLOSED';
}

@Controller('dashboard')
@UseGuards(JwtGuard)
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly credit: CreditService,
    private readonly tickets: TicketsService,
  ) {}

  @Get('tickets')
  listTickets(
    @CurrentUser() user: AuthUser,
    @Query('status') status?: string,
    @Query('category') category?: string,
    @Query('organizerId') organizerId?: string,
  ) {
    return this.tickets.list(user, { status, category, organizerId });
  }
  @Post('tickets')
  createTicket(@CurrentUser() user: AuthUser, @Body() dto: CreateTicketDto) {
    return this.tickets.create(user, dto);
  }
  @Get('tickets/:id')
  getTicket(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.tickets.get(user, id);
  }
  @Post('tickets/:id/messages')
  replyTicket(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ReplyTicketDto,
  ) {
    return this.tickets.reply(user, id, dto);
  }
  @Patch('tickets/:id/status')
  updateTicketStatus(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateTicketStatusDto,
  ) {
    return this.tickets.updateStatus(user, id, dto);
  }

  @Get('credit/summary')
  creditSummary(@CurrentUser() user: AuthUser) {
    return this.credit.summary(user);
  }
  @Get('credit/transactions')
  creditTransactions(
    @CurrentUser() user: AuthUser,
    @Query('organizerId') organizerId?: string,
  ) {
    return this.credit.transactions(user, organizerId);
  }
  @Post('admin/organizers/:id/credit/top-up')
  creditTopUp(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreditTopUpDto,
  ) {
    return this.credit.topUp(user, id, dto);
  }
  @Patch('admin/organizers/:id/credit/settings')
  creditSettings(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CreditSettingsDto,
  ) {
    return this.credit.updateSettings(user, id, dto);
  }

  @Get('admin/organizers/:id/workspace')
  organizerWorkspace(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.dashboard.organizerWorkspace(user, id);
  }
  @Get('trips/:id/participants')
  tripParticipants(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.dashboard.tripParticipants(user, id);
  }
  @Get(':role/:section')
  section(
    @CurrentUser() user: AuthUser,
    @Param('role') role: string,
    @Param('section') section: string,
  ) {
    return this.dashboard.section(user, role, section);
  }
  @Post('admin/organizers')
  createOrganizer(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateOrganizerDto,
  ) {
    return this.dashboard.createOrganizer(user, dto);
  }
  @Patch('organizers/:id')
  updateOrganizer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateOrganizerDto,
  ) {
    return this.dashboard.updateOrganizer(user, id, dto);
  }
  @Patch('organizer/settings/location')
  updateAgencyLocation(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAgencyLocationDto,
  ) {
    return this.dashboard.updateAgencyLocation(user, dto);
  }
  @Patch('organizer/settings/profile')
  updateAgencyProfile(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAgencyProfileDto,
  ) {
    return this.dashboard.updateAgencyProfile(user, dto);
  }
  @Post('organizer/settings/email/request-otp')
  requestAgencyEmailOtp(
    @CurrentUser() user: AuthUser,
    @Body() dto: RequestEmailOtpDto,
    @Headers('accept-language') locale?: string,
  ) {
    return this.dashboard.requestAgencyEmailOtp(user, dto.newEmail, locale);
  }
  @Post('organizer/settings/email/confirm')
  confirmAgencyEmailOtp(
    @CurrentUser() user: AuthUser,
    @Body() dto: ConfirmEmailOtpDto,
  ) {
    return this.dashboard.confirmAgencyEmailOtp(user, dto);
  }
  @Post('admin/categories')
  createCategory(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCatalogDto,
  ) {
    return this.dashboard.createCategory(user, dto);
  }
  @Patch('categories/:id')
  updateCategory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCatalogDto,
  ) {
    return this.dashboard.updateCategory(user, id, dto);
  }
  @Post('admin/destinations')
  createDestination(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCatalogDto,
  ) {
    return this.dashboard.createDestination(user, dto);
  }
  @Patch('destinations/:id')
  updateDestination(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCatalogDto,
  ) {
    return this.dashboard.updateDestination(user, id, dto);
  }
  @Post('admin/complaints')
  createComplaint(
    @CurrentUser() user: AuthUser,
    @Body() dto: ComplaintDto,
  ) {
    return this.dashboard.createComplaint(user, dto);
  }
  @Post('organizer/trips')
  createTrip(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTripDto,
  ) {
    return this.dashboard.createTrip(user, dto);
  }
  @Post('admin/trips')
  createAdminTrip(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTripDto,
  ) {
    return this.dashboard.createTrip(user, dto);
  }
  @Patch('trips/:id')
  updateTrip(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateTripDto,
  ) {
    return this.dashboard.updateTrip(user, id, dto);
  }
  @Post('trips/:id/images')
  @UseInterceptors(
    FileInterceptor('image', { limits: { fileSize: 8 * 1024 * 1024 } }),
  )
  uploadTripImage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @UploadedFile()
    file?: {
      originalname: string;
      mimetype: string;
      size: number;
      buffer: Buffer;
    },
  ) {
    return this.dashboard.uploadTripImage(user, id, file);
  }
  @Delete('trips/:id/images/:imageId')
  deleteTripImage(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('imageId') imageId: string,
  ) {
    return this.dashboard.deleteTripImage(user, id, imageId);
  }
  @Post(':role/bookings')
  createBooking(
    @CurrentUser() user: AuthUser,
    @Param('role') role: string,
    @Body() dto: CreateManagedBookingDto,
  ) {
    return this.dashboard.createManagedBooking(user, role, dto);
  }
  @Patch('bookings/:id')
  updateBooking(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateBookingDto,
  ) {
    return this.dashboard.updateBooking(user, id, dto);
  }
  @Delete('bookings/:id')
  deleteBooking(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.dashboard.deleteBooking(user, id);
  }
  @Patch('bookings/:id/decision')
  decideBooking(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: BookingDecisionDto,
  ) {
    return this.dashboard.decideBooking(user, id, dto);
  }
  @Patch('bookings/:id/extend')
  extendBookingDeadline(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ExtendDeadlineDto,
  ) {
    return this.dashboard.extendBookingDeadline(user, id, dto);
  }
  @Post('bookings/:id/travelers')
  addTraveler(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: ManagedTravelerInputDto,
  ) {
    return this.dashboard.addBookingTraveler(user, id, dto);
  }
  @Patch('bookings/:id/travelers/:travelerId')
  editTraveler(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('travelerId') travelerId: string,
    @Body() dto: ManagedTravelerInputDto,
  ) {
    return this.dashboard.updateBookingTraveler(user, id, travelerId, dto);
  }
  @Delete('bookings/:id/travelers/:travelerId')
  removeTraveler(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Param('travelerId') travelerId: string,
  ) {
    return this.dashboard.deleteBookingTraveler(user, id, travelerId);
  }
  @Patch('admin/organizers/:id/verification')
  verifyOrganizer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: VerificationDto,
  ) {
    return this.dashboard.verifyOrganizer(user, id, dto);
  }
  @Post('organizer/team')
  createMember(@CurrentUser() user: AuthUser, @Body() dto: CreateMemberDto) {
    return this.dashboard.createMember(user, dto);
  }
  @Patch(':resource/:id/status')
  updateStatus(
    @CurrentUser() user: AuthUser,
    @Param('resource') resource: string,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.dashboard.updateStatus(user, resource, id, dto);
  }
  @Patch('admin/organizers/:id/commission')
  commission(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CommissionDto,
  ) {
    return this.dashboard.updateCommission(user, id, dto.commissionRate);
  }
}
