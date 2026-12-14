import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MyContributionComponent } from './my-contribution.component';
import { provideTestDefaults } from '../../../testing/test-providers';
import { AuthService } from '../../auth/auth.service';

describe('MyContributionComponent', () => {
  let component: MyContributionComponent;
  let fixture: ComponentFixture<MyContributionComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MyContributionComponent],
      providers: [provideTestDefaults()]
    })
    .compileComponents();

    // The route is behind AuthGuard, so a logged-in user always has an ID.
    spyOn(TestBed.inject(AuthService), 'getUserId').and.returnValue('user-1');

    fixture = TestBed.createComponent(MyContributionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
