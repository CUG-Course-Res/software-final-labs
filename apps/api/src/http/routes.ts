import type { FastifyInstance } from "fastify";
import {
  ApplicationError,
  type ApplicationServices,
} from "../application/index.js";
import {
  parseDeviceListQuery,
  parseImportRows,
  parsePathProductNo,
  parseSaveDeviceInput,
  parseStatisticsInput,
} from "./input.js";
import {
  ApiInputError,
  DatabaseNotConfiguredError,
} from "./errors.js";
import { parseImportFile } from "../import/index.js";

export interface RouteDependencies {
  readonly getServices: () => ApplicationServices;
}

export function registerRoutes(
  app: FastifyInstance,
  dependencies: RouteDependencies,
): void {
  app.get("/health", async () => ({
    status: "ok",
    service: "software-final-api",
  }));

  app.post("/api/devices", async (request, reply) => {
    const services = dependencies.getServices();
    const result = await services.createOrUpdateDevice(
      parseSaveDeviceInput(request.body),
    );

    return reply
      .code(result.action === "created" ? 201 : 200)
      .send(result);
  });

  app.get("/api/devices", async (request) => {
    const services = dependencies.getServices();
    const devices = await services.listDevices(
      parseDeviceListQuery(request.query),
    );

    return { devices };
  });

  app.get("/api/devices/:productNo/report", async (request) => {
    const services = dependencies.getServices();
    return services.generateReport(parsePathProductNo(request.params));
  });

  app.get("/api/devices/:productNo", async (request, reply) => {
    const services = dependencies.getServices();
    const productNo = parsePathProductNo(request.params);
    const device = await services.getDevice(productNo);

    if (!device) {
      return reply.code(404).send({
        error: {
          code: "DEVICE_NOT_FOUND",
          message: `Device "${productNo}" was not found.`,
        },
      });
    }

    return device;
  });

  app.put("/api/devices/:productNo", async (request, reply) => {
    const services = dependencies.getServices();
    const productNo = parsePathProductNo(request.params);
    const input = parseSaveDeviceInput(request.body);

    if (input.productNo.trim() !== productNo.trim()) {
      throw new ApiInputError(
        "The body productNo must match the path productNo.",
      );
    }

    if (!(await services.getDevice(productNo))) {
      throw new ApplicationError(
        "DEVICE_NOT_FOUND",
        `Device "${productNo.trim()}" was not found.`,
      );
    }

    const result = await services.createOrUpdateDevice(input);
    return reply.send(result);
  });

  app.delete("/api/devices/:productNo", async (request) => {
    const services = dependencies.getServices();
    return services.deleteDevice(parsePathProductNo(request.params));
  });

  app.post("/api/import/rows", async (request) => {
    const services = dependencies.getServices();
    return services.importDevices(parseImportRows(request.body));
  });

  app.post("/api/import", async (request) => {
    const upload = await request.file();
    if (!upload) {
      throw new ApiInputError('multipart field "file" is required.');
    }
    if (upload.fieldname !== "file") {
      throw new ApiInputError('multipart file field must be named "file".');
    }

    const services = dependencies.getServices();
    const parsed = parseImportFile(await upload.toBuffer(), upload.filename);
    const imported = await services.importDevices(parsed.rows);

    return {
      successes: imported.successes,
      errors: [...parsed.errors, ...imported.errors],
    };
  });

  app.get("/api/statistics", async (request) => {
    const services = dependencies.getServices();
    return services.calculateStatistics(parseStatisticsInput(request.query));
  });
}

export function createServiceResolver(
  services: ApplicationServices | undefined,
): () => ApplicationServices {
  return () => {
    if (!services) {
      throw new DatabaseNotConfiguredError();
    }

    return services;
  };
}
