## **Identity State**

| State | Meaning |
|---|---|
| `IDLE` | No identity retrieval has been initiated. |
| `LOADING` | Identity is being retrieved from the backend. |
| `LOADED` | Application identity has been successfully retrieved and is available. |
| `ERROR` | Identity retrieval or validation failed. |

## **Session State**

| State | Meaning |
|---|---|
| `INITIALIZING` | Firebase has not yet settled its initial authentication state. |
| `AUTHENTICATED` | Firebase has established an authenticated user session. |
| `UNAUTHENTICATED` | Firebase has established that no authenticated user session exists. |
| `ERROR` | Session initialization or restoration failed. |

## **Auth State**

| State | Meaning |
|---|---|
| `INITIALIZING` | Session initialization is in progress. |
| `UNAUTHENTICATED` | No authenticated user session exists. |
| `HYDRATING_IDENTITY` | An authenticated session exists, but application identity is not yet available. |
| `READY` | An authenticated session and its corresponding application identity are available and validated. |
| `ERROR` | Session restoration, identity retrieval or identity validation failed. |

## **Relationship Between Session, Identity and Auth States**

Session state represents the user's authentication status within Firebase,
while identity state represents the availability of the user's application
identity within FlockTrack.

Auth state is derived from both session and identity states. It determines
whether the user is ready to access the application workspace.

An authenticated session alone does not guarantee application access.
The application identity must also be available and belong to the
currently authenticated Firebase user.

## **Authentication Readiness**

| Property | Meaning |
|---|---|
| `isReady` | Authentication is complete and the user can enter the application workspace. |
| `isSettled` | Authentication has reached a definite outcome: `READY`, `UNAUTHENTICATED` or `ERROR`. |
| `isProcessing` | An explicit authentication operation is currently in progress. |

An authentication state can be settled without being ready.

`isSettled` helps determine application startup readiness, while
`isReady` determines whether the user can access the authenticated
workspace.

`isProcessing` prevents overlapping authentication operations and
allows the UI to disable relevant actions while an operation is ongoing.