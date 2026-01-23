"""
Custom Middleware for TheLSC Backend

This module contains custom middleware for:
1. Request timing and tracing (TimingMiddleware)
2. Security headers (SecurityHeadersMiddleware)

Reference: ACTION_PLAN.md - Phase 1 Observability Stack
"""

import time
import logging
import uuid
from typing import Callable

from fastapi import Request, Response
from starlette.middleware.base import BaseHTTPMiddleware, RequestResponseEndpoint
from starlette.types import ASGIApp

logger = logging.getLogger("api")


class TimingMiddleware(BaseHTTPMiddleware):
    """
    Middleware that adds request timing and tracing headers.
    
    For every request, this middleware:
    1. Generates a unique request ID
    2. Tracks response time
    3. Adds X-Request-ID and X-Response-Time headers
    4. Logs request completion with timing
    """

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        # Generate unique request ID (short for readability)
        request_id = str(uuid.uuid4())[:8]
        start_time = time.perf_counter()
        
        # Add request ID to state for use in handlers/exception handlers
        request.state.request_id = request_id
        
        # Process the request
        response = await call_next(request)
        
        # Calculate duration
        duration_ms = (time.perf_counter() - start_time) * 1000
        
        # Log request details (structured for parsing)
        # Skip logging for health checks and static files to reduce noise
        path = request.url.path
        if not path.startswith(("/health", "/ping", "/_next", "/static")):
            logger.info(
                f"[{request_id}] {request.method} {path} "
                f"-> {response.status_code} ({duration_ms:.2f}ms)"
            )
        
        # Add timing headers for client-side debugging
        response.headers["X-Request-ID"] = request_id
        response.headers["X-Response-Time"] = f"{duration_ms:.2f}ms"
        
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    """
    Middleware that adds security headers to all responses.
    
    These headers help protect against common web vulnerabilities:
    - XSS (Cross-Site Scripting)
    - Clickjacking
    - MIME-type sniffing
    - Information disclosure
    
    Reference: OWASP Secure Headers Project
    https://owasp.org/www-project-secure-headers/
    """

    def __init__(self, app: ASGIApp, is_production: bool = True):
        super().__init__(app)
        self.is_production = is_production

    async def dispatch(
        self, request: Request, call_next: RequestResponseEndpoint
    ) -> Response:
        response = await call_next(request)
        
        # Core security headers (always apply)
        
        # Prevent MIME type sniffing
        response.headers["X-Content-Type-Options"] = "nosniff"
        
        # Prevent clickjacking - allow framing from same origin only
        response.headers["X-Frame-Options"] = "SAMEORIGIN"
        
        # Enable XSS filter in older browsers
        response.headers["X-XSS-Protection"] = "1; mode=block"
        
        # Control referrer information
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        
        # Prevent browsers from caching sensitive API responses
        # Only for API routes, not static files
        if request.url.path.startswith(("/api", "/auth", "/vendor", "/customer")):
            response.headers["Cache-Control"] = "no-store, max-age=0"
            response.headers["Pragma"] = "no-cache"
        
        # Production-only headers
        if self.is_production:
            # Remove server version disclosure
            if "server" in response.headers:
                del response.headers["server"]
            
            # Strict Transport Security (HSTS)
            # max-age=1 year, include subdomains
            response.headers["Strict-Transport-Security"] = (
                "max-age=31536000; includeSubDomains"
            )
            
            # Content Security Policy for API
            # Very restrictive since this is an API, not a web page
            response.headers["Content-Security-Policy"] = (
                "default-src 'none'; frame-ancestors 'none'"
            )
            
            # Permissions Policy (formerly Feature-Policy)
            # Disable all browser features for API responses
            response.headers["Permissions-Policy"] = (
                "accelerometer=(), camera=(), geolocation=(), gyroscope=(), "
                "magnetometer=(), microphone=(), payment=(), usb=()"
            )
        
        return response
