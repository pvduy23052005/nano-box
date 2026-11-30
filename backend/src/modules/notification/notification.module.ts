import { Module } from '@nestjs/common';
import { UserModule } from '../user/user.module';
import { NotificationListener } from './presentation/listener/notification.listener';

@Module({
  imports: [UserModule],
  providers: [NotificationListener],
})
export class NotificationModule {}
