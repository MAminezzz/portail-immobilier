from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import create_access_token, get_agent_for_user, get_current_user, hash_password, verify_password
from app.db import get_db
from app.models import ClientNotification, User
from app.schemas import LoginRequest, RegisterRequest, TokenOut, UserOut
from app.services.mailer import send_welcome_email

router = APIRouter(prefix="/api/auth", tags=["Authentification"])


def _to_user_out(db: Session, user: User) -> UserOut:
    agent = get_agent_for_user(db, user)
    return UserOut(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        phone=user.phone,
        role=user.role,
        agent_id=agent.id if agent else None,
        agency_id=agent.agency_id if agent else None,
    )


@router.post("/register", response_model=TokenOut, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Annotated[Session, Depends(get_db)]):
    existing = db.query(User).filter(User.email == payload.email.lower()).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Un compte existe déjà avec cet e-mail")

    user = User(
        email=payload.email.lower(),
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        role="client",
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    email_sent_at = None
    try:
        if send_welcome_email(user.email, user.full_name):
            email_sent_at = datetime.now(timezone.utc)
    except Exception:
        pass

    try:
        db.add(
            ClientNotification(
                user_id=user.id,
                kind="welcome",
                title=f"Bienvenue sur AtlasImmo, {user.full_name} !",
                message=f"Votre compte est prêt. Un e-mail de bienvenue a été envoyé à {user.email}.",
                email_sent_at=email_sent_at,
                is_read=False,
            )
        )
        db.commit()
    except Exception:
        db.rollback()

    token = create_access_token(user)
    return TokenOut(access_token=token, user=_to_user_out(db, user))


@router.post("/login", response_model=TokenOut)
def login(payload: LoginRequest, db: Annotated[Session, Depends(get_db)]):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Identifiants invalides")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Compte désactivé")
    token = create_access_token(user)
    return TokenOut(access_token=token, user=_to_user_out(db, user))


@router.get("/me", response_model=UserOut)
def me(user: Annotated[User, Depends(get_current_user)], db: Annotated[Session, Depends(get_db)]):
    return _to_user_out(db, user)
