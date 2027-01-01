import { computed, inject, linkedSignal, Service } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiClient } from '../../../../../core/api/api-client';
import { AuthService } from '../../../../../platform/identity/services/auth/auth.service';
import { AuthStateEnum } from '../../../../../platform/identity/enums/authState.enum';
import type { Registration, PeopleMember } from '../models/people-member.model';

@Service()
export class PeopleService {
  private readonly auth = inject(AuthService);
  private readonly api = inject(ApiClient);
  private readonly identity = computed(() => {
    const state = this.auth.state();
    return state.status === AuthStateEnum.READY ? state.identity : null;
  });
  readonly canRegister = computed(
    () => this.identity()?.permissions.includes('people.persons.register') ?? false,
  );
  private readonly memberState = linkedSignal({
    source: this.identity,
    computation: (): readonly PeopleMember[] => [],
  });
  readonly members = this.memberState.asReadonly();

  async registerPerson(input: Registration) {
    const requester = this.identity();
    if (!requester || !this.canRegister()) throw new Error('Registration is not permitted.');

    const result = await firstValueFrom(
      this.api.post<{
        id: string;
        firstName: string;
        lastName: string;
        createdAt: string;
      }>('/api/people/persons', input),
    );

    if (this.identity() !== requester) return;
    const visitor: PeopleMember = {
      id: result.id,
      name: result.firstName + ' ' + result.lastName,
      phone: input.phoneNumbers[0].phoneNumber,
      classification: 'Visitor',
      unit: 'Unassigned',
      status: 'Active',
      joinedOn: result.createdAt.slice(0, 10),
    };
    this.memberState.update((people) => [visitor, ...people]);
    return visitor;
  }
}
