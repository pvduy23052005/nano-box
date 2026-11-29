import { NotificationRepositoryAdapter } from '../../ports/notification.port';
import { GetNotificationsUseCase } from '../get-notifications.use-case';
import { GetUnreadNotificationCountUseCase } from '../get-unread-count.use-case';
import { MarkNotificationAsReadUseCase } from '../mark-notification-as-read.use-case';
import { MarkAllNotificationsAsReadUseCase } from '../mark-all-notifications-as-read.use-case';
import { CreateNotificationUseCase } from '../create-notification.use-case';
import { NotificationType } from '../../../domain/notification.type';

const makeMockNotificationRepository =
  (): jest.Mocked<NotificationRepositoryAdapter> => ({
    save: jest.fn(),
    saveMany: jest.fn(),
    findById: jest.fn(),
    findByRecipientWithPagination: jest.fn(),
    countUnreadByRecipient: jest.fn(),
    markAsRead: jest.fn(),
    markAllAsRead: jest.fn(),
  });

describe('Notification Use Cases', () => {
  let repository: jest.Mocked<NotificationRepositoryAdapter>;

  beforeEach(() => {
    repository = makeMockNotificationRepository();
  });

  describe('CreateNotificationUseCase', () => {
    it('should save and return notification for single recipient', async () => {
      const useCase = new CreateNotificationUseCase(repository);
      const mockSaved = {
        id: 'n1',
        recipientId: 'u2',
        senderId: 'u1',
        type: NotificationType.NEW_MESSAGE,
        title: 'Tin nhắn mới',
        content: 'Alo',
        metadata: { roomId: 'r1' },
        isRead: false,
      };

      repository.save.mockResolvedValue(mockSaved);

      const result = await useCase.execute({
        recipientId: 'u2',
        senderId: 'u1',
        type: NotificationType.NEW_MESSAGE,
        title: 'Tin nhắn mới',
        content: 'Alo',
        metadata: { roomId: 'r1' },
      });

      expect(repository.save).toHaveBeenCalled();
      expect(result).toEqual(mockSaved);
    });

    it('should dedupe recipientIds and save batch notifications', async () => {
      const useCase = new CreateNotificationUseCase(repository);
      const mockSavedList = [
        {
          id: 'n1',
          recipientId: 'u2',
          senderId: 'u1',
          type: NotificationType.MENTION,
          title: 'User 1',
          content: 'User 1 đã nhắc đến bạn trong một tin nhắn.',
          metadata: { roomId: 'r1', messageId: 'm1' },
          isRead: false,
        },
        {
          id: 'n2',
          recipientId: 'u3',
          senderId: 'u1',
          type: NotificationType.MENTION,
          title: 'User 1',
          content: 'User 1 đã nhắc đến bạn trong một tin nhắn.',
          metadata: { roomId: 'r1', messageId: 'm1' },
          isRead: false,
        },
      ];

      repository.saveMany.mockResolvedValue(mockSavedList);

      const result = await useCase.executeMany({
        recipientIds: ['u2', ' u3 ', 'u2', ''],
        senderId: 'u1',
        type: NotificationType.MENTION,
        title: 'User 1',
        content: 'User 1 đã nhắc đến bạn trong một tin nhắn.',
        metadata: { roomId: 'r1', messageId: 'm1' },
      });

      expect(repository.saveMany).toHaveBeenCalledTimes(1);
      const entities = repository.saveMany.mock.calls[0][0];
      expect(entities).toHaveLength(2);
      expect(entities.map((entity) => entity.getRecipientId())).toEqual([
        'u2',
        'u3',
      ]);
      expect(result).toEqual(mockSavedList);
    });

    it('should return empty array without saving when no valid recipientIds exist', async () => {
      const useCase = new CreateNotificationUseCase(repository);

      const result = await useCase.executeMany({
        recipientIds: ['   ', ''],
        senderId: 'u1',
        type: NotificationType.MENTION,
        title: 'User 1',
        content: 'User 1 đã nhắc đến bạn trong một tin nhắn.',
        metadata: { roomId: 'r1', messageId: 'm1' },
      });

      expect(repository.saveMany).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });

  describe('GetNotificationsUseCase', () => {
    it('should delegate findByRecipientWithPagination to repository', async () => {
      const useCase = new GetNotificationsUseCase(repository);
      const mockResult = {
        items: [
          {
            id: 'n1',
            recipientId: 'u1',
            senderId: 'u2',
            type: NotificationType.NEW_MESSAGE,
            title: 'Tin nhắn mới',
            content: 'Xin chào',
            metadata: { roomId: 'r1' },
            isRead: false,
          },
        ],
        nextCursor: null,
        hasMore: false,
        unreadCount: 1,
      };

      repository.findByRecipientWithPagination.mockResolvedValue(mockResult);

      const result = await useCase.execute('u1', 10, 'cursor-1');

      expect(repository.findByRecipientWithPagination).toHaveBeenCalledWith({
        recipientId: 'u1',
        limit: 10,
        cursor: 'cursor-1',
      });
      expect(result).toEqual(mockResult);
    });
  });

  describe('GetUnreadNotificationCountUseCase', () => {
    it('should delegate countUnreadByRecipient to repository', async () => {
      const useCase = new GetUnreadNotificationCountUseCase(repository);
      repository.countUnreadByRecipient.mockResolvedValue(5);

      const count = await useCase.execute('u1');

      expect(repository.countUnreadByRecipient).toHaveBeenCalledWith('u1');
      expect(count).toBe(5);
    });
  });

  describe('MarkNotificationAsReadUseCase', () => {
    it('should delegate markAsRead to repository', async () => {
      const useCase = new MarkNotificationAsReadUseCase(repository);
      repository.markAsRead.mockResolvedValue(true);

      const success = await useCase.execute('n1', 'u1');

      expect(repository.markAsRead).toHaveBeenCalledWith('n1', 'u1');
      expect(success).toBe(true);
    });
  });

  describe('MarkAllNotificationsAsReadUseCase', () => {
    it('should delegate markAllAsRead to repository', async () => {
      const useCase = new MarkAllNotificationsAsReadUseCase(repository);
      repository.markAllAsRead.mockResolvedValue(true);

      const success = await useCase.execute('u1');

      expect(repository.markAllAsRead).toHaveBeenCalledWith('u1');
      expect(success).toBe(true);
    });
  });
});
