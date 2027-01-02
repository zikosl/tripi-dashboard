import {
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';
import { CurrentUser, type AuthUser, JwtGuard } from '../common/auth.js';
import { AuthService } from './auth.service.js';

class RegisterDto {
  @IsString() @MaxLength(80) firstName!: string;
  @IsString() @MaxLength(80) lastName!: string;
  @IsEmail() email!: string;
  @Matches(/^0[567]\d{8}$/, {
    message: 'Phone must be a valid Algerian mobile number.',
  })
  phone!: string;
  @IsString() @MinLength(10) password!: string;
}
class LoginDto {
  @IsEmail() email!: string;
  @IsString() password!: string;
}
class RequestOtpDto {
  @IsEmail() email!: string;
}
class VerifyOtpDto {
  @IsEmail() email!: string;
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits.' }) code!: string;
}
class CompleteOtpDto {
  @IsString() onboardingToken!: string;
  @IsString() @MinLength(2) @MaxLength(120) fullName!: string;
  @IsString()
  @Matches(/^0[567]\d{8}$/, {
    message: 'Phone must be a valid Algerian mobile number.',
  })
  phone!: string;
}
class CompleteAgencyRegisterDto {
  @IsString() registrationToken!: string;
  @IsString() @MinLength(2) @MaxLength(120) agencyName!: string;
  @IsString()
  @Matches(/^0[567]\d{8}$/, {
    message: 'Phone must be a valid Algerian mobile number.',
  })
  agencyPhone!: string;
  @IsOptional() @IsString() @MaxLength(80) agencyWilaya?: string;
  @IsOptional() @IsString() @MaxLength(80) agencyCity?: string;
  @IsOptional() @IsString() @MaxLength(200) agencyAddress?: string;
  @IsOptional() @IsString() @MaxLength(600) description?: string;
  @IsString() @MinLength(2) @MaxLength(80) ownerFirstName!: string;
  @IsString() @MinLength(2) @MaxLength(80) ownerLastName!: string;
  @IsString() @MinLength(10) ownerPassword!: string;
}
class RequestEmailChangeDto {
  @IsEmail() newEmail!: string;
}
class ConfirmEmailChangeDto {
  @IsEmail() newEmail!: string;
  @Matches(/^\d{6}$/, { message: 'Code must be 6 digits.' }) code!: string;
}
class UpdatePasswordDto {
  @IsString() currentPassword!: string;
  @IsString() @MinLength(10) newPassword!: string;
}
class UpdateMeDto {
  @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @MaxLength(120) fullName?: string;
  @IsOptional() @IsString() phone?: string;
}
class GoogleAuthDto {
  @IsString() @MinLength(20) idToken!: string;
}
class AppleAuthDto {
  @IsString() @MinLength(20) identityToken!: string;
  @IsOptional() @IsString() @MaxLength(120) fullName?: string;
}
class RefreshDto {
  @IsString() refreshToken!: string;
}

@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  register(@Body() dto: RegisterDto, @Req() req: Request) {
    return this.auth.register(dto, req);
  }
  @Post('login')
  login(@Body() dto: LoginDto, @Req() req: Request) {
    return this.auth.login(dto, req);
  }

  // Customer OTP auth
  @Post('otp/request')
  requestOtp(
    @Body() dto: RequestOtpDto,
    @Headers('accept-language') locale?: string,
  ) {
    return this.auth.requestOtp(dto.email, locale);
  }
  @Post('otp/verify')
  verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    return this.auth.verifyOtp(dto, req);
  }
  @Post('otp/complete')
  completeOtp(@Body() dto: CompleteOtpDto, @Req() req: Request) {
    return this.auth.completeOtpProfile(dto, req);
  }

  // OAuth social sign-in (Google & Apple)
  @Post('oauth/google')
  googleAuth(@Body() dto: GoogleAuthDto, @Req() req: Request) {
    return this.auth.signInWithGoogle(dto.idToken, req);
  }
  @Post('oauth/apple')
  appleAuth(@Body() dto: AppleAuthDto, @Req() req: Request) {
    return this.auth.signInWithApple(dto.identityToken, dto.fullName, req);
  }

  // Agency Self-Registration with Email OTP
  @Post('agency/register/request-otp')
  requestAgencyOtp(
    @Body() dto: RequestOtpDto,
    @Headers('accept-language') locale?: string,
  ) {
    return this.auth.requestAgencyRegistrationOtp(dto.email, locale);
  }
  @Post('agency/register/verify-otp')
  verifyAgencyOtp(@Body() dto: VerifyOtpDto) {
    return this.auth.verifyAgencyRegistrationOtp(dto);
  }
  @Post('agency/register/complete')
  completeAgencyRegister(
    @Body() dto: CompleteAgencyRegisterDto,
    @Req() req: Request,
  ) {
    return this.auth.completeAgencyRegistration(dto, req);
  }

  @Post('refresh')
  refresh(@Body() dto: RefreshDto, @Req() req: Request) {
    return this.auth.refresh(dto.refreshToken, req);
  }
  @Post('logout')
  logout(@Body() dto: RefreshDto) {
    return this.auth.logout(dto.refreshToken);
  }

  @Get('me')
  @UseGuards(JwtGuard)
  me(
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') locale?: string,
  ) {
    return this.auth.me(user.sub, locale);
  }
  @Patch('me')
  @UseGuards(JwtGuard)
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.auth.updateMe(user.sub, dto);
  }
  @Post('me/email/request-otp')
  @UseGuards(JwtGuard)
  requestEmailChange(
    @CurrentUser() user: AuthUser,
    @Body() dto: RequestEmailChangeDto,
    @Headers('accept-language') locale?: string,
  ) {
    return this.auth.requestEmailChangeOtp(user.sub, dto.newEmail, locale);
  }
  @Post('me/email/confirm')
  @UseGuards(JwtGuard)
  confirmEmailChange(
    @CurrentUser() user: AuthUser,
    @Body() dto: ConfirmEmailChangeDto,
  ) {
    return this.auth.confirmEmailChangeOtp(user.sub, dto);
  }
  @Patch('me/password')
  @UseGuards(JwtGuard)
  updatePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdatePasswordDto,
  ) {
    return this.auth.updatePassword(user.sub, dto);
  }
}
