"""Bounds on router transport work shared by requests and collectors."""
import asyncio
from collections.abc import Callable
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore
from typing import ParamSpec, TypeVar

from fastapi import HTTPException

P = ParamSpec("P")
T = TypeVar("T")

_workers = ThreadPoolExecutor(max_workers=8, thread_name_prefix="vyos-ssh")
_slots = BoundedSemaphore(16)


async def run_ssh(fn: Callable[P, T], *args: P.args, **kwargs: P.kwargs) -> T:
    if not _slots.acquire(blocking=False):
        raise HTTPException(503, "Router is busy. Try again shortly.", headers={"Retry-After": "5"})
    try:
        work = _workers.submit(fn, *args, **kwargs)
    except BaseException:
        _slots.release()
        raise
    # Running Paramiko calls can outlive browser disconnects and coroutine cancellation.
    work.add_done_callback(lambda _: _slots.release())
    return await asyncio.wrap_future(work)
