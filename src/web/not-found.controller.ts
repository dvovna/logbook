import { Get, NotFoundException } from '@nestjs/common';
import { PublicPages } from 'src/web/web-controller.decorator';

// Any other address under /app: the last controller of the module, so that
// it takes only what no page does.
@PublicPages('app')
export class WebNotFoundController {
  @Get('*path')
  public notFound(): never {
    throw new NotFoundException();
  }
}
