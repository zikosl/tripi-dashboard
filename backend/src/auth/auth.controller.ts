import { Body, Controller, Get, Headers, Patch, Post, Req, UseGuards } from '@nestjs/common';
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
  @Matches(/^0[567]\d{8}$/, { message: 'Phone must be a valid Algerian mobile number.' })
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
  @IsString() @Matches(/^0[567]\d{8}$/, { message: 'Phone must be a valid Algerian mobile number.' })
  phone!: string;
}
class UpdateMeDto {
  @IsOptional() @IsString() @MaxLength(80) firstName?: string;
  @IsOptional() @IsString() @MaxLength(80) lastName?: string;
  @IsOptional() @IsString() @MaxLength(120) fullName?: string;
  @IsOptional() @IsString() phone?: string;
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
  me(@CurrentUser() user: AuthUser, @Headers('accept-language') locale?: string) {
    return this.auth.me(user.sub, locale);
  }
  @Patch('me')
  @UseGuards(JwtGuard)
  updateMe(@CurrentUser() user: AuthUser, @Body() dto: UpdateMeDto) {
    return this.auth.updateMe(user.sub, dto);
  }
}
