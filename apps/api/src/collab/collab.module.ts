import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ProjectsModule } from '../projects/projects.module';
import { ShareModule } from '../share/share.module';
import { CollabService } from './collab.service';
import { DocRoomService } from './doc-room.service';
import { YjsPersistenceService } from './yjs-persistence.service';

@Module({
  imports: [AuthModule, ProjectsModule, ShareModule],
  providers: [CollabService, DocRoomService, YjsPersistenceService],
  exports: [CollabService],
})
export class CollabModule {}
