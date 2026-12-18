import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { Response } from 'express';

/**
 * Converts every error into a consistent JSON shape:
 * { statusCode, error, message, timestamp, path }
 * Stack traces and internal details are logged server-side, never returned.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<{ url: string }>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Internal server error';
    let error = 'Internal Server Error';

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as string | { message?: string | string[]; error?: string };
      if (typeof body === 'string') {
        message = body;
      } else {
        message = body.message ?? exception.message;
        error = body.error ?? error;
      }
      error = HttpStatus[status] ? HttpStatus[status].toString().replace(/_/g, ' ') : error;
    } else if (exception instanceof Prisma.PrismaClientValidationError) {
      // Usually a null or wrong-typed value that passed DTO checks. Report it as a client error.
      status = HttpStatus.BAD_REQUEST;
      message = 'The request contains a value the database cannot accept';
      error = 'Bad Request';
    } else if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      if (exception.code === 'P2025') {
        status = HttpStatus.NOT_FOUND;
        message = 'Record not found';
      } else if (exception.code === 'P2002') {
        status = HttpStatus.CONFLICT;
        message = 'A record with the same unique value already exists';
      } else if (exception.code === 'P2003') {
        status = HttpStatus.BAD_REQUEST;
        message = 'A referenced record does not exist';
      }
      error = HttpStatus[status]?.toString().replace(/_/g, ' ') ?? error;
    }

    if (status >= 500) {
      this.logger.error(
        `Unhandled error on ${request.url}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(status).json({
      statusCode: status,
      error,
      message,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}
