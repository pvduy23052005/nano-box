import { RoomRepositoryAdapter } from '../ports/room.ports';
import { RoomProps } from '../../domain/room.type';
import { MemberStatus } from '../../domain/chat.enum';
import { DomainValidationException } from 'src/infrastructure/common/customs/domain-validation.exception';

export class GetRoomsByStatusUseCase {
  constructor(private readonly roomRepository: RoomRepositoryAdapter) {}

  async execute(
    userId: string,
    status: MemberStatus,
    search?: string,
  ): Promise<RoomProps[]> {
    if (!Object.values(MemberStatus).includes(status)) {
      throw new DomainValidationException({
        status: 'Trạng thái không hợp lệ',
      });
    }

    if (search && search.trim().length > 100) {
      throw new DomainValidationException({
        search: 'Từ khóa tìm kiếm tối đa 100 ký tự',
      });
    }

    return await this.roomRepository.findRoomsByUserIdAndStatus(
      userId,
      status,
      search,
    );
  }
}
