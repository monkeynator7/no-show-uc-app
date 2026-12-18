from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from noshow_api.api.errors import register_error_handlers
from noshow_api.api.routes import (
    appointments,
    demo,
    offers,
    patients,
    reports,
    session,
    slots,
)
from noshow_api.config import get_settings


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="No-show: cupos que no se pierden",
        version="0.1.0",
        # Under /api so one route serves the whole backend, locally (Vite proxy) and on Vercel.
        docs_url="/api/docs",
        openapi_url="/api/openapi.json",
        redoc_url=None,
        description=(
            "API para la agenda ambulatoria: registrar asistencia y ofrecer cada cupo liberado "
            "a la persona correcta de la lista de espera. Datos 100 % ficticios.\n\n"
            "Elige una usuaria con `GET /api/staff` y envía su id en el header `X-Staff-Id`."
        ),
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_methods=["GET", "POST", "PUT"],
        allow_headers=["Content-Type", "X-Staff-Id"],
    )
    register_error_handlers(app)

    api = APIRouter(prefix="/api")
    for module in (session, appointments, slots, offers, patients, reports, demo):
        api.include_router(module.router)

    @api.get("/health", tags=["sesión"], summary="Estado del servicio")
    def health() -> dict[str, str]:
        return {"status": "ok"}

    app.include_router(api)
    return app


app = create_app()
