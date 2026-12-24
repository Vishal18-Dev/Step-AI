import { Injectable, type OnApplicationBootstrap, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { ACCESS_POLICY } from './access.decorator.js';

/** Stops the API from starting if any route has not declared who may use it. */
@Injectable()
export class AccessPolicyCheck implements OnApplicationBootstrap {
  constructor(
    private readonly discovery: DiscoveryService,
    private readonly scanner: MetadataScanner,
    private readonly reflector: Reflector,
  ) {}

  onApplicationBootstrap(): void {
    const missing: string[] = [];
    for (const { instance, metatype } of this.discovery.getControllers()) {
      if (!instance || !metatype) continue;
      const prototype = Object.getPrototypeOf(instance) as Record<string, () => unknown>;
      for (const name of this.scanner.getAllMethodNames(prototype)) {
        const handler = prototype[name];
        if (!handler || !Reflect.hasMetadata(PATH_METADATA, handler)) continue;
        if (this.reflector.getAllAndOverride(ACCESS_POLICY, [handler, metatype])) continue;
        const method = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod;
        missing.push(`${RequestMethod[method]} ${metatype.name}.${name}`);
      }
    }
    if (missing.length > 0) {
      throw new Error(`Routes without an access policy: ${missing.join(', ')}`);
    }
  }
}
