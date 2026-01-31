import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import { 
  Search, 
  Star, 
  Filter, 
  X, 
  Users,
  SlidersHorizontal,
  Calendar,
  Minus,
  Plus,
} from "lucide-react";
import { addDays, differenceInDays, format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { Calendar as CalendarComponent } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
  SheetFooter,
} from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { Slider } from "@/components/ui/slider";
import type { Room, Review, RoomCategory, RoomFilters } from "@shared/schema";
import { roomCategories, predefinedAmenities } from "@shared/schema";

interface RoomWithReviews extends Room {
  reviews: Review[];
  averageRating: number;
}

function RoomCard({
  room,
  bookingSearch,
}: {
  room: RoomWithReviews;
  bookingSearch?: { checkIn?: string; checkOut?: string; guests?: number };
}) {
  return (
    <Card className="overflow-hidden group hover-elevate" data-testid={`card-room-${room._id}`}>
      <div className="flex flex-col md:flex-row">
        <div className="relative md:w-72 lg:w-80 shrink-0">
          <div className="aspect-[4/3] md:aspect-auto md:h-full overflow-hidden">
            {room.images[0] ? (
              <img
                src={room.images[0]}
                alt={room.name}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full bg-muted flex items-center justify-center min-h-[200px]">
                <span className="text-muted-foreground">No image</span>
              </div>
            )}
          </div>
          <div className="absolute top-3 left-3">
            <Badge variant="secondary" className="bg-primary text-primary-foreground">
              {room.category}
            </Badge>
          </div>
        </div>
        
        <CardContent className="flex-1 p-5 flex flex-col">
          <div className="flex items-start justify-between gap-2 mb-2">
            <h3 className="font-semibold text-xl">{room.name}</h3>
            {room.averageRating > 0 && (
              <div className="flex items-center gap-1 shrink-0">
                <Star className="h-4 w-4 fill-yellow-400 text-yellow-400" />
                <span className="text-sm font-medium">{room.averageRating.toFixed(1)}</span>
                <span className="text-xs text-muted-foreground">
                  ({room.reviews.length} reviews)
                </span>
              </div>
            )}
          </div>
          
          <p className="text-sm text-muted-foreground line-clamp-2 mb-4">
            {room.description}
          </p>
          
          <div className="flex flex-wrap gap-2 mb-4">
            {room.amenities.slice(0, 4).map((amenity) => (
              <Badge key={amenity} variant="outline" className="text-xs">
                {amenity}
              </Badge>
            ))}
            {room.amenities.length > 4 && (
              <Badge variant="outline" className="text-xs">
                +{room.amenities.length - 4} more
              </Badge>
            )}
          </div>
          
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-4">
            <Users className="h-4 w-4" />
            <span>Up to {room.capacity} guests</span>
          </div>
          
          <div className="mt-auto flex items-center justify-between gap-4">
            <div>
              <span className="text-2xl font-bold">${room.pricePerNight}</span>
              <span className="text-sm text-muted-foreground">/night</span>
            </div>
            <div className="flex gap-2">
              <Button variant="outline" asChild>
                <Link
                  href={
                    `/rooms/${room._id}` +
                    (bookingSearch?.checkIn && bookingSearch?.checkOut
                      ? `?checkIn=${encodeURIComponent(bookingSearch.checkIn)}&checkOut=${encodeURIComponent(
                          bookingSearch.checkOut
                        )}&guests=${bookingSearch.guests ?? 1}`
                      : "")
                  }
                  data-testid={`link-view-room-${room._id}`}
                >
                  View
                </Link>
              </Button>

              <Button asChild disabled={!bookingSearch?.checkIn || !bookingSearch?.checkOut}>
                <Link
                  href={
                    bookingSearch?.checkIn && bookingSearch?.checkOut
                      ? `/booking?roomId=${room._id}&checkIn=${encodeURIComponent(
                          bookingSearch.checkIn
                        )}&checkOut=${encodeURIComponent(bookingSearch.checkOut)}&guests=${bookingSearch.guests ?? 1}`
                      : `/rooms/${room._id}`
                  }
                  data-testid={`link-book-room-${room._id}`}
                >
                  Book
                </Link>
              </Button>
            </div>
          </div>
        </CardContent>
      </div>
    </Card>
  );
}

function RoomCardSkeleton() {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col md:flex-row">
        <Skeleton className="aspect-[4/3] md:w-72 lg:w-80 md:aspect-auto md:h-64" />
        <CardContent className="flex-1 p-5 space-y-4">
          <div className="flex justify-between">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-4 w-16" />
          </div>
          <Skeleton className="h-4 w-full" />
          <Skeleton className="h-4 w-3/4" />
          <div className="flex gap-2">
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-6 w-16" />
            <Skeleton className="h-6 w-16" />
          </div>
          <div className="flex justify-between items-center pt-4">
            <Skeleton className="h-8 w-24" />
            <Skeleton className="h-10 w-28" />
          </div>
        </CardContent>
      </div>
    </Card>
  );
}

export default function Rooms() {
  const [location, setLocation] = useLocation();
  const search = useSearch();

  const [filters, setFilters] = useState<RoomFilters>({});
  const [searchQuery, setSearchQuery] = useState("");
  const [priceRange, setPriceRange] = useState([0, 1000]);
  const [selectedAmenities, setSelectedAmenities] = useState<string[]>([]);
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  // If the user arrived here from the Home availability search, preserve those params.
  const searchParams = useMemo(() => new URLSearchParams(search || ""), [search]);
  const checkIn = searchParams.get("checkIn") || undefined;
  const checkOut = searchParams.get("checkOut") || undefined;
  const guests = searchParams.get("guests") ? Number(searchParams.get("guests")) : undefined;

  // Sticky availability bar state
  const [checkInDate, setCheckInDate] = useState<Date | undefined>(
    checkIn ? new Date(checkIn) : undefined
  );
  const [checkOutDate, setCheckOutDate] = useState<Date | undefined>(
    checkOut ? new Date(checkOut) : undefined
  );
  const [guestCount, setGuestCount] = useState<number>(
    typeof guests === "number" && !Number.isNaN(guests) ? guests : 1
  );

  // Keep sticky bar in sync when URL query changes
  useEffect(() => {
    setCheckInDate(checkIn ? new Date(checkIn) : undefined);
    setCheckOutDate(checkOut ? new Date(checkOut) : undefined);
    setGuestCount(typeof guests === "number" && !Number.isNaN(guests) ? guests : 1);
  }, [checkIn, checkOut, guests]);

  const stayNights = useMemo(() => {
    if (!checkInDate || !checkOutDate) return 0;
    return Math.max(0, differenceInDays(checkOutDate, checkInDate));
  }, [checkInDate, checkOutDate]);

  const applyAvailabilitySearch = () => {
    if (!checkInDate || !checkOutDate || stayNights < 1) return;
    const next = new URLSearchParams(search || "");
    next.set("checkIn", checkInDate.toISOString());
    next.set("checkOut", checkOutDate.toISOString());
    next.set("guests", String(guestCount));
    setLocation(`/rooms?${next.toString()}`);
  };

  const clearAvailability = () => {
    const next = new URLSearchParams(search || "");
    next.delete("checkIn");
    next.delete("checkOut");
    next.delete("guests");
    const qs = next.toString();
    setLocation(qs ? `/rooms?${qs}` : "/rooms");
  };

  const queryParams = new URLSearchParams();
  if (filters.category) queryParams.set("category", filters.category);
  if (filters.minPrice) queryParams.set("minPrice", String(filters.minPrice));
  if (filters.maxPrice) queryParams.set("maxPrice", String(filters.maxPrice));
  if (filters.amenities?.length) queryParams.set("amenities", filters.amenities.join(","));

  if (checkIn) queryParams.set("checkIn", checkIn);
  if (checkOut) queryParams.set("checkOut", checkOut);
  if (typeof guests === "number" && !Number.isNaN(guests)) queryParams.set("guests", String(guests));

  const apiUrl = `/api/rooms${queryParams.toString() ? `?${queryParams.toString()}` : ""}`;

  const { data: rooms, isLoading } = useQuery<RoomWithReviews[]>({
    queryKey: [apiUrl],
  });

  const filteredRooms = rooms?.filter((room) => {
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      if (
        !room.name.toLowerCase().includes(query) &&
        !room.description.toLowerCase().includes(query)
      ) {
        return false;
      }
    }
    return true;
  });

  const applyFilters = () => {
    setFilters({
      ...filters,
      minPrice: priceRange[0] > 0 ? priceRange[0] : undefined,
      maxPrice: priceRange[1] < 1000 ? priceRange[1] : undefined,
      amenities: selectedAmenities.length > 0 ? selectedAmenities : undefined,
    });
    setIsFilterOpen(false);
  };

  const clearFilters = () => {
    setFilters({});
    setPriceRange([0, 1000]);
    setSelectedAmenities([]);
    setSearchQuery("");
  };

  const hasActiveFilters = 
    filters.category || 
    filters.minPrice || 
    filters.maxPrice || 
    (filters.amenities && filters.amenities.length > 0);

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-card border-b">
        <div className="container mx-auto px-4 py-8">
          <h1 className="text-3xl md:text-4xl font-serif font-bold mb-2">
            Our Rooms
          </h1>
          <p className="text-muted-foreground">
            Find your perfect accommodation from our collection of luxury rooms.
          </p>
        </div>
      </div>

      <div className="container mx-auto px-4 py-8">
        {/* Sticky availability bar */}
        <div className="sticky top-16 z-20 mb-6">
          <Card className="border bg-card/95 backdrop-blur supports-[backdrop-filter]:bg-card/75">
            <CardContent className="p-4">
              <div className="flex flex-col md:flex-row md:items-end gap-3">
                <div className="flex-1 grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <Label className="text-xs">Check-in</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full justify-start text-left font-normal"
                          data-testid="rooms-check-in"
                        >
                          <Calendar className="mr-2 h-4 w-4" />
                          {checkInDate ? format(checkInDate, "MMM d, yyyy") : "Select date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <CalendarComponent
                          mode="single"
                          selected={checkInDate}
                          onSelect={(d) => {
                            setCheckInDate(d);
                            // If checkout is before new checkin, reset it
                            if (d && checkOutDate && checkOutDate <= addDays(d, 0)) {
                              setCheckOutDate(undefined);
                            }
                          }}
                          disabled={(date) => date < new Date()}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div>
                    <Label className="text-xs">Check-out</Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          variant="outline"
                          className="w-full justify-start text-left font-normal"
                          data-testid="rooms-check-out"
                        >
                          <Calendar className="mr-2 h-4 w-4" />
                          {checkOutDate ? format(checkOutDate, "MMM d, yyyy") : "Select date"}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <CalendarComponent
                          mode="single"
                          selected={checkOutDate}
                          onSelect={setCheckOutDate}
                          disabled={(date) =>
                            date < (checkInDate ? addDays(checkInDate, 1) : new Date())
                          }
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                  </div>

                  <div>
                    <Label className="text-xs">Guests</Label>
                    <div className="flex items-center justify-between px-3 h-10 rounded-md border bg-background">
                      <span className="text-sm">{guestCount} guest{guestCount > 1 ? "s" : ""}</span>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setGuestCount((g) => Math.max(1, g - 1))}
                          disabled={guestCount <= 1}
                        >
                          <Minus className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setGuestCount((g) => g + 1)}
                        >
                          <Plus className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2">
                  <Button
                    onClick={applyAvailabilitySearch}
                    disabled={!checkInDate || !checkOutDate || stayNights < 1}
                    data-testid="rooms-search-availability"
                  >
                    Search Availability
                  </Button>
                  {(checkIn || checkOut) && (
                    <Button
                      variant="outline"
                      onClick={clearAvailability}
                      data-testid="rooms-clear-availability"
                    >
                      Clear dates
                    </Button>
                  )}
                </div>
              </div>

              <div className="mt-2 text-xs text-muted-foreground flex items-center justify-between">
                <span>
                  {checkInDate && checkOutDate && stayNights > 0
                    ? `${stayNights} night${stayNights > 1 ? "s" : ""} · availability shown below`
                    : "Pick dates to see available rooms"}
                </span>
                {(checkIn || checkOut) && (
                  <span className="hidden sm:inline">Tip: update dates anytime — results refresh instantly</span>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col md:flex-row gap-4 mb-8">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search rooms..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
              data-testid="input-search-rooms"
            />
          </div>

          <Select
            value={filters.category || "all"}
            onValueChange={(value) =>
              setFilters({
                ...filters,
                category: value === "all" ? undefined : (value as RoomCategory),
              })
            }
          >
            <SelectTrigger className="w-full md:w-48" data-testid="select-category">
              <SelectValue placeholder="Category" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Categories</SelectItem>
              {roomCategories.map((category) => (
                <SelectItem key={category} value={category}>
                  {category}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Sheet open={isFilterOpen} onOpenChange={setIsFilterOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="gap-2" data-testid="button-filters">
                <SlidersHorizontal className="h-4 w-4" />
                Filters
                {hasActiveFilters && (
                  <Badge variant="secondary" className="ml-1">Active</Badge>
                )}
              </Button>
            </SheetTrigger>
            <SheetContent className="w-full sm:max-w-md">
              <SheetHeader>
                <SheetTitle>Filter Rooms</SheetTitle>
              </SheetHeader>
              
              <div className="py-6 space-y-6">
                <div className="space-y-4">
                  <Label>Price Range (per night)</Label>
                  <Slider
                    value={priceRange}
                    onValueChange={setPriceRange}
                    min={0}
                    max={1000}
                    step={50}
                    data-testid="slider-price-range"
                  />
                  <div className="flex items-center justify-between text-sm text-muted-foreground">
                    <span>${priceRange[0]}</span>
                    <span>${priceRange[1]}+</span>
                  </div>
                </div>

                <div className="space-y-4">
                  <Label>Amenities</Label>
                  <div className="grid grid-cols-2 gap-3 max-h-64 overflow-y-auto">
                    {predefinedAmenities.filter(a => a !== "Other").map((amenity) => (
                      <div key={amenity} className="flex items-center space-x-2">
                        <Checkbox
                          id={amenity}
                          checked={selectedAmenities.includes(amenity)}
                          onCheckedChange={(checked) => {
                            setSelectedAmenities(
                              checked
                                ? [...selectedAmenities, amenity]
                                : selectedAmenities.filter((a) => a !== amenity)
                            );
                          }}
                          data-testid={`checkbox-amenity-${amenity}`}
                        />
                        <label
                          htmlFor={amenity}
                          className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer"
                        >
                          {amenity}
                        </label>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <SheetFooter className="gap-2">
                <Button variant="outline" onClick={clearFilters} data-testid="button-clear-filters">
                  Clear All
                </Button>
                <Button onClick={applyFilters} data-testid="button-apply-filters">
                  Apply Filters
                </Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>

          {hasActiveFilters && (
            <Button 
              variant="ghost" 
              size="icon"
              onClick={clearFilters}
              data-testid="button-clear-all-filters"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        {hasActiveFilters && (
          <div className="flex flex-wrap gap-2 mb-6">
            {filters.category && (
              <Badge variant="secondary" className="gap-1">
                {filters.category}
                <X
                  className="h-3 w-3 cursor-pointer"
                  onClick={() => setFilters({ ...filters, category: undefined })}
                />
              </Badge>
            )}
            {(filters.minPrice || filters.maxPrice) && (
              <Badge variant="secondary" className="gap-1">
                ${filters.minPrice || 0} - ${filters.maxPrice || "1000+"}
                <X
                  className="h-3 w-3 cursor-pointer"
                  onClick={() => setFilters({ ...filters, minPrice: undefined, maxPrice: undefined })}
                />
              </Badge>
            )}
            {filters.amenities?.map((amenity) => (
              <Badge key={amenity} variant="secondary" className="gap-1">
                {amenity}
                <X
                  className="h-3 w-3 cursor-pointer"
                  onClick={() =>
                    setFilters({
                      ...filters,
                      amenities: filters.amenities?.filter((a) => a !== amenity),
                    })
                  }
                />
              </Badge>
            ))}
          </div>
        )}

        <div className="space-y-6">
          {isLoading ? (
            <>
              <RoomCardSkeleton />
              <RoomCardSkeleton />
              <RoomCardSkeleton />
            </>
          ) : filteredRooms && filteredRooms.length > 0 ? (
            filteredRooms.map((room) => (
              <RoomCard
                key={room._id}
                room={room}
                bookingSearch={{
                  checkIn,
                  checkOut,
                  guests,
                }}
              />
            ))
          ) : (
            <div className="text-center py-16">
              <Filter className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <h3 className="text-lg font-semibold mb-2">
                {checkIn && checkOut ? "No rooms available" : "No rooms found"}
              </h3>
              <p className="text-muted-foreground mb-6 max-w-xl mx-auto">
                {checkIn && checkOut
                  ? "Nothing is available for those dates. Try a different date range or clear dates to browse everything."
                  : "Try adjusting your filters or search criteria."}
              </p>
              <div className="flex flex-col sm:flex-row items-center justify-center gap-2">
                <Button variant="outline" onClick={clearFilters}>
                  Clear Filters
                </Button>
                {(checkIn || checkOut) && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
                    >
                      Change dates
                    </Button>
                    <Button variant="secondary" onClick={clearAvailability}>
                      Show all rooms
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
