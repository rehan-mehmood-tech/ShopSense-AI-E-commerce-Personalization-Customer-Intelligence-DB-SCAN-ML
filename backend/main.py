import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from .artifacts import load_artifacts
from .config import artifact_dir, cache_dir, cors_origins
from .routes import router

logger = logging.getLogger("uvicorn.error")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        app.state.artifacts = load_artifacts(artifact_dir(), cache_dir())
    except Exception as error:
        raise RuntimeError(f"ShopSense artifact initialization failed: {error}") from error
    logger.info("Validated %s historical purchase lines", app.state.artifacts.summary["transactionCount"])
    yield


app = FastAPI(title="ShopSense AI", version="1.0.0", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1_000)
app.add_middleware(
    CORSMiddleware, allow_origins=cors_origins(), allow_methods=["GET"], allow_headers=["Accept"],
)
app.include_router(router)


@app.exception_handler(Exception)
async def unexpected_error(request: Request, error: Exception):
    logger.error("Unhandled ShopSense request error", exc_info=error)
    return JSONResponse(status_code=500, content={"detail": "Historical data could not be loaded. Please retry."})
