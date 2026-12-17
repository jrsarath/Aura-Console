import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { RequireCapability, type AdminAuthenticatedRequest } from '@/common/auth/rbac';
import { SearchQueryDto } from './search.dto';
import { SearchService } from './search.service';

@ApiTags('search')
@Controller('api/admin/search')
export class SearchController {
  constructor(private readonly searchService: SearchService) {}

  @Get()
  @RequireCapability('devices:read')
  search(@Req() req: AdminAuthenticatedRequest, @Query() query: SearchQueryDto) {
    const role = req.operator?.role ?? 'viewer';
    return this.searchService.search(query.q, role, query.limit ?? 8);
  }
}
