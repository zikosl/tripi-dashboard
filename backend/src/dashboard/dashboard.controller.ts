import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsEmail,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { CurrentUser, type AuthUser, JwtGuard } from '../common/auth.js';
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
  @IsString() categoryId!: string;
  @IsString() destinationId!: string;
  @IsString() departureWilaya!: string;
  @IsString() departureCity!: string;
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
  @IsNumber() @Min(1) totalSeats!: number;
  @IsOptional() @IsString() organizerId?: string;
}
class UpdateTripDto {
  @IsOptional() @IsString() titleAr?: string;
  @IsOptional() @IsString() titleEn?: string;
  @IsOptional() @IsString() descriptionAr?: string;
  @IsOptional() @IsString() descriptionEn?: string;
  @IsOptional() @IsString() departureWilaya?: string;
  @IsOptional() @IsString() departureCity?: string;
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
  @IsOptional() @IsNumber() @Min(1) totalSeats?: number;
}
class ManagedTravelerDto {
  @IsString() @MinLength(1) firstName!: string;
  @IsString() @MinLength(1) lastName!: string;
}
class CreateManagedBookingDto {
  @IsEmail() customerEmail!: string;
  @IsString() tripId!: string;
  @IsNumber() @Min(1) seatCount!: number;
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ManagedTravelerDto)
  travelers!: ManagedTravelerDto[];
  @IsEnum(['CASH', 'BANK_TRANSFER', 'PAYMENT_PROOF']) paymentMethod!:
    'CASH' | 'BANK_TRANSFER' | 'PAYMENT_PROOF';
}
class UpdateBookingDto {
  @IsOptional() @IsNumber() @Min(1) seatCount?: number;
  @IsOptional() @IsString() organizerNotes?: string;
  @IsOptional()
  @IsEnum([
    'PENDING_PAYMENT',
    'PAYMENT_REVIEW',
    'CONFIRMED',
    'CANCELLED_BY_ORGANIZER',
    'COMPLETED',
  ])
  status?:
    | 'PENDING_PAYMENT'
    | 'PAYMENT_REVIEW'
    | 'CONFIRMED'
    | 'CANCELLED_BY_ORGANIZER'
    | 'COMPLETED';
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

@Controller('dashboard')
@UseGuards(JwtGuard)
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}
  @Get(':role/:section') section(
    @CurrentUser() user: AuthUser,
    @Param('role') role: string,
    @Param('section') section: string,
  ) {
    return this.dashboard.section(user, role, section);
  }
  @Post('admin/organizers') createOrganizer(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateOrganizerDto,
  ) {
    return this.dashboard.createOrganizer(user, dto);
  }
  @Patch('organizers/:id') updateOrganizer(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateOrganizerDto,
  ) {
    return this.dashboard.updateOrganizer(user, id, dto);
  }
  @Patch('organizer/settings/location') updateAgencyLocation(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateAgencyLocationDto,
  ) {
    return this.dashboard.updateAgencyLocation(user, dto);
  }
  @Post('admin/categories') createCategory(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCatalogDto,
  ) {
    return this.dashboard.createCategory(user, dto);
  }
  @Patch('categories/:id') updateCategory(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCatalogDto,
  ) {
    return this.dashboard.updateCategory(user, id, dto);
  }
  @Post('admin/destinations') createDestination(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCatalogDto,
  ) {
    return this.dashboard.createDestination(user, dto);
  }
  @Patch('destinations/:id') updateDestination(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCatalogDto,
  ) {
    return this.dashboard.updateDestination(user, id, dto);
  }
  @Post('admin/complaints') createComplaint(
    @CurrentUser() user: AuthUser,
    @Body() dto: ComplaintDto,
  ) {
    return this.dashboard.createComplaint(user, dto);
  }
  @Post('organizer/trips') createTrip(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTripDto,
  ) {
    return this.dashboard.createTrip(user, dto);
  }
  @Post('admin/trips') createAdminTrip(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateTripDto,
  ) {
    return this.dashboard.createTrip(user, dto);
  }
  @Patch('trips/:id') updateTrip(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateTripDto,
  ) {
    return this.dashboard.updateTrip(user, id, dto);
  }
  @Post(':role/bookings') createBooking(
    @CurrentUser() user: AuthUser,
    @Param('role') role: string,
    @Body() dto: CreateManagedBookingDto,
  ) {
    return this.dashboard.createManagedBooking(user, role, dto);
  }
  @Patch('bookings/:id') updateBooking(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateBookingDto,
  ) {
    return this.dashboard.updateBooking(user, id, dto);
  }
  @Delete('bookings/:id') deleteBooking(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
  ) {
    return this.dashboard.deleteBooking(user, id);
  }
  @Post('organizer/team') createMember(
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateMemberDto,
  ) {
    return this.dashboard.createMember(user, dto);
  }
  @Patch(':resource/:id/status') updateStatus(
    @CurrentUser() user: AuthUser,
    @Param('resource') resource: string,
    @Param('id') id: string,
    @Body() dto: StatusDto,
  ) {
    return this.dashboard.updateStatus(user, resource, id, dto);
  }
  @Patch('admin/organizers/:id/commission') commission(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: CommissionDto,
  ) {
    return this.dashboard.updateCommission(user, id, dto.commissionRate);
  }
}
