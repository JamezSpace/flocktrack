import { Component } from '@angular/core';
import { WorkspaceSidebar } from '../../components/workspace-sidebar/workspace-sidebar';

@Component({
  imports: [WorkspaceSidebar],
  selector: 'app-workspace-layout',
  styleUrl: './workspace-layout.css',
  templateUrl: './workspace-layout.html',
})
export class WorkspaceLayout {}
