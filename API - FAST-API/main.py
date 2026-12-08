from fastapi import FastAPI, HTTPException, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime, timedelta, timezone
from jose import JWTError, jwt  # pyright: ignore[reportMissingModuleSource]
from passlib.context import CryptContext  # type: ignore

app = FastAPI(
    title="FastAPI Kedai Pedas & Mie CRUD + JWT",
    version="1.0.0",
)

# CORS agar Next.js (localhost:3000) bisa mengakses API
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# JWT CONFIGURATION
SECRET_KEY = "rahasia_super_aman_ganti_dengan_key_acak"
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_MINUTES = 60

# PASSWORD HASH
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

# HTTP BEARER
security = HTTPBearer()


# MODEL DATA PRODUK / MENU
class Item(BaseModel):
    name: Optional[str] = None
    Umur: Optional[int] = None  # Dipakai sebagai stok porsi tersedia
    description: Optional[str] = None
    price: Optional[float] = None


# MODEL LOGIN
class LoginRequest(BaseModel):
    username: str
    password: str


# MODEL PESANAN PELANGGAN
class OrderItemEntry(BaseModel):
    item_id: int
    name: str
    price: float
    qty: int
    spicyLevel: str
    note: Optional[str] = ""


class CreateOrderRequest(BaseModel):
    customerName: str
    tableOrType: str
    items: List[OrderItemEntry]
    totalPrice: float


class UpdateOrderStatusRequest(BaseModel):
    status: str


# SIMULASI DATABASE USER 
users_db = {
    "admin": {
        "username": "admin",
        "hashed_password": "$2b$12$0MK6vj8hnLVo9lLuq2qRcOJlNbgTt.pMJFCXX3P1GB6uZ0S1Cx7H.",
        "role": "admin",
    }
}

# SIMULASI DATABASE MENU AWAL
items_db = {
    1: {
        "name": "Mi Iblis",
        "Umur": 35,
        "description": "Mi pedas manis gurih dengan topping ayam cincang & pangsit goreng",
        "price": 11500,
    },
    2: {
        "name": "Mi Setan",
        "Umur": 30,
        "description": "Mi pedas asin gurih khas kedai dengan taburan bawang goreng",
        "price": 11500,
    },
    3: {
        "name": "Udang Keju",
        "Umur": 25,
        "description": "Camilan udang renyah balutan keju lumer (3 pcs)",
        "price": 10500,
    },
    4: {
        "name": "Es Gobak Sodor",
        "Umur": 40,
        "description": "Minuman segar aneka buah, cincau, dan sirup manis dingin",
        "price": 13500,
    },
}

# SIMULASI DATABASE PESANAN
orders_db: List[dict] = []
order_counter = 100


# VERIFY PASSWORD
def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return pwd_context.verify(plain_password, hashed_password)
    except Exception:
        return False


# CREATE JWT TOKEN
def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


# GET CURRENT USER (ADMIN JWT)
def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Token tidak valid atau telah kedaluwarsa.",
        headers={"WWW-Authenticate": "Bearer"},
    )

    token = credentials.credentials
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        username = payload.get("sub")
        role = payload.get("role")
        if not username or not role:
            raise credentials_exception
    except JWTError:
        raise credentials_exception

    user = users_db.get(username)
    if user is None:
        raise credentials_exception

    return user


# ROOT
@app.get("/")
async def root():
    return {
        "message": "FastAPI Kedai Pedas & Mie CRUD API is running",
        "authentication": "JWT",
    }


# LOGIN ADMIN
@app.post("/login")
async def login(request: LoginRequest):
    user = users_db.get(request.username)
    if user is None:
        raise HTTPException(
            status_code=401,
            detail="Username atau password salah",
        )

    if not verify_password(request.password, user["hashed_password"]):
        raise HTTPException(
            status_code=401,
            detail="Username atau password salah",
        )

    access_token = create_access_token(
        {
            "sub": user["username"],
            "role": user["role"],
        }
    )
    return {
        "access_token": access_token,
        "token_type": "bearer",
    }


# CEK USER LOGIN
@app.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return {
        "username": current_user["username"],
        "role": current_user["role"],
    }


# READ ALL ITEMS - GET /items (TIDAK WAJIB JWT)
@app.get("/items")
async def read_all_items():
    return {
        "items": [
            {"id": item_id, "item": item_data}
            for item_id, item_data in sorted(items_db.items())
        ]
    }


# CREATE ITEM - POST /items/{item_id} (WAJIB JWT)
@app.post("/items/{item_id}")
async def create_item(
    item_id: int,
    item: Item,
    current_user: dict = Depends(get_current_user),
):
    if item_id in items_db:
        raise HTTPException(
            status_code=409,
            detail="Item already exists",
        )
    items_db[item_id] = item.model_dump()
    return {
        "message": f"Produk berhasil ditambahkan oleh {current_user['username']}",
        "item": items_db[item_id],
    }


# READ ITEM BY ID - GET /items/{item_id} (TIDAK WAJIB JWT)
@app.get("/items/{item_id}")
async def read_item(item_id: int):
    if item_id not in items_db:
        raise HTTPException(
            status_code=404,
            detail="Item nggak Ada",
        )
    return {
        "item_id": item_id,
        "item": items_db[item_id],
    }


# UPDATE ITEM - PUT /items/{item_id} (WAJIB JWT)
@app.put("/items/{item_id}")
async def update_item(
    item_id: int,
    item: Item,
    current_user: dict = Depends(get_current_user),
):
    if item_id not in items_db:
        raise HTTPException(
            status_code=404,
            detail="Item not found",
        )
    items_db[item_id] = item.model_dump()
    return {
        "message": f"Produk berhasil diperbarui oleh {current_user['username']}",
        "item": items_db[item_id],
    }


# DELETE ITEM - DELETE /items/{item_id} (WAJIB JWT)
@app.delete("/items/{item_id}")
async def delete_item(
    item_id: int,
    current_user: dict = Depends(get_current_user),
):
    if item_id not in items_db:
        raise HTTPException(
            status_code=404,
            detail="Item not found",
        )
    deleted_item = items_db.pop(item_id)
    return {
        "message": f"Produk berhasil dihapus oleh {current_user['username']}",
        "deleted_item": deleted_item,
    }


# ================= ENDPOINT PESANAN =================

# GET ALL ORDERS (TIDAK WAJIB JWT AGAR USER BISA LIHAT ANTREAN)
@app.get("/orders")
async def get_all_orders():
    return {"orders": orders_db}


# CREATE ORDER (USER MEMBUAT PESANAN -> OTOMATIS DAPAT ID ORD-XXX & POTONG STOK)
@app.post("/orders")
async def create_order(payload: CreateOrderRequest):
    global order_counter
    if not payload.items:
        raise HTTPException(status_code=400, detail="Keranjang pesanan kosong.")

    # Validasi & kurangi stok porsi di items_db
    for entry in payload.items:
        if entry.item_id in items_db:
            current_stock = items_db[entry.item_id].get("Umur")
            if current_stock is not None:
                if current_stock < entry.qty:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Stok '{entry.name}' tidak mencukupi (sisa {current_stock}).",
                    )
                items_db[entry.item_id]["Umur"] = max(0, current_stock - entry.qty)

    order_counter += 1
    new_order = {
        "orderId": f"ORD-{order_counter}",
        "customerName": payload.customerName.strip() or "Pelanggan",
        "tableOrType": payload.tableOrType,
        "items": [item.model_dump() for item in payload.items],
        "totalPrice": payload.totalPrice,
        "status": "Menunggu",
        "createdAt": datetime.now().strftime("%H:%M"),
    }
    orders_db.insert(0, new_order)
    return {
        "message": f"Pesanan {new_order['orderId']} berhasil dibuat!",
        "order": new_order,
    }


# UPDATE STATUS ORDER (WAJIB ADMIN JWT)
@app.put("/orders/{order_id}/status")
async def update_order_status(
    order_id: str,
    payload: UpdateOrderStatusRequest,
    current_user: dict = Depends(get_current_user),
):
    allowed = {"Menunggu", "Dimasak", "Siap Diambil", "Selesai", "Dibatalkan"}
    if payload.status not in allowed:
        raise HTTPException(status_code=400, detail="Status pesanan tidak valid.")

    for order in orders_db:
        if order["orderId"] == order_id:
            order["status"] = payload.status
            return {
                "message": f"Status {order_id} diubah menjadi {payload.status} oleh {current_user['username']}",
                "order": order,
            }

    raise HTTPException(status_code=404, detail="Pesanan tidak ditemukan.")
