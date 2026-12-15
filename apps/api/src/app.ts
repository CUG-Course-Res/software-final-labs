import cors from "@fastify/cors";
import Fastify, { type FastifyError } from "fastify";
import { DomainError } from "@software-final/domain";
import {
  ApplicationError,
  createApplicationServices,
  type ApplicationServices,
} from "./application/index.js";
import {
  createDb,
  type DatabaseClient,
} from "./infrastructure/db/client.js";
import { DrizzleDeviceQuery } from "./infrastructure/device-query.js";
import { DrizzleDeviceRepository } from "./infrastructure/device-repository.js";
import {
  ApiInputError,
  DatabaseNotConfiguredError,
} from "./http/errors.js";
import {
  createServiceResolver,
  registerRoutes,
} from "./http/routes.js";

export interface BuildAppOptions {
  readonly services?: ApplicationServices;
  readonly databaseUrl?: string;
  readonly logger?: boolean;
}

export function buildApp(options: BuildAppOptions = {}) {
  const app = Fastify({
    logger: options.logger ?? true,
  });

  app.register(cors, {
    origin: true,
  });

  let database: DatabaseClient | undefined;
  let services = options.services;
  const connectionString = options.databaseUrl ?? process.env.DATABASE_URL;

  if (!services && connectionString) {
    database = createDb(connectionString);
    services = createApplicationServices({
      deviceRepository: new DrizzleDeviceRepository(database.db),
      deviceQuery: new DrizzleDeviceQuery(database.db),
    });
  }

  registerRoutes(app, {
    getServices: createServiceResolver(services),
  });

  app.setErrorHandler((error, _request, reply) => {
    const mapped = mapError(error);
    if (mapped.statusCode >= 500) {
      app.log.error(error);
    }

    return reply.code(mapped.statusCode).send({
      error: {
        code: mapped.code,
        message: mapped.message,
      },
    });
  });

  if (database) {
    app.addHook("onClose", async () => {
      await database?.pool.end();
    });
  }

  return app;
}

interface MappedError {
  readonly statusCode: number;
  readonly code: string;
  readonly message: string;
}

function mapError(error: unknown): MappedError {
  if (error instanceof ApiInputError) {
    return {
      statusCode: 400,
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof DomainError) {
    return {
      statusCode: 400,
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof ApplicationError) {
    return {
      statusCode: error.code === "DEVICE_NOT_FOUND" ? 404 : 400,
      code: error.code,
      message: error.message,
    };
  }

  if (error instanceof DatabaseNotConfiguredError) {
    return {
      statusCode: 503,
      code: error.code,
      message: error.message,
    };
  }

  const fastifyError = error as FastifyError;
  if (fastifyError.code?.startsWith("FST_ERR_")) {
    return {
      statusCode: 400,
      code: fastifyError.code,
      message: fastifyError.message,
    };
  }

  return {
    statusCode: 500,
    code: "INTERNAL_SERVER_ERROR",
    message: "An unexpected error occurred.",
  };
}
