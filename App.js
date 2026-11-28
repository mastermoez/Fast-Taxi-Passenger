import React, { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, SafeAreaView, StatusBar, ScrollView,
  KeyboardAvoidingView, Platform, Alert
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import * as Location from 'expo-location';

const YANGON = {
  latitude: 16.8661,
  longitude: 96.1951,
  latitudeDelta: 0.06,
  longitudeDelta: 0.06,
};

const DEFAULT_PRICE_PER_KM = 1000;

const cars = [
  { id: 'economy', name: 'အသေးစားကား', icon: '🚕', price: 'သက်သာသောနှုန်း' },
  { id: 'comfort', name: 'အဆင့်မြင့်ကား', icon: '🚖', price: 'သက်တောင့်သက်သာ' },
  { id: 'family', name: 'မိသားစုကား', icon: '🚙', price: 'လူများများစီးနိုင်' },
];

export default function App() {
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [passengerName, setPassengerName] = useState('Fast Taxi ခရီးသည်');
  const [editingProfile, setEditingProfile] = useState(false);
  const [language, setLanguage] = useState('my');
  const [loggedIn, setLoggedIn] = useState(false);
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [selectedCar, setSelectedCar] = useState('economy');
  const [activeTab, setActiveTab] = useState('home');
  const [currentLocation, setCurrentLocation] = useState(null);
  const [pickupCoords, setPickupCoords] = useState(null);
  const [destinationCoords, setDestinationCoords] = useState(null);
  const [mapSelectMode, setMapSelectMode] = useState('pickup');
  const [mapRegion, setMapRegion] = useState(YANGON);
  const [locationLoading, setLocationLoading] = useState(false);
  const [tripHistory, setTripHistory] = useState([]);
  const [activeRide, setActiveRide] = useState(null);
  const [rideStatus, setRideStatus] = useState('idle');
  const [notifications, setNotifications] = useState([]);
  const [fareRate, setFareRate] = useState(DEFAULT_PRICE_PER_KM);

  useEffect(() => {
    const loadFareRate = async () => {
      try {
        const { data, error } = await supabase
          .from('taxi_fare_settings')
          .select('price_per_km')
          .order('id', { ascending: true })
          .limit(1)
          .maybeSingle();

        if (error) throw error;
        if (data) setFareRate(Number(data.price_per_km));
      } catch (error) {
        console.log('Fare rate load error:', error.message);
      }
    };

    loadFareRate();
  }, []);


  useEffect(() => {
    const loadPassengerData = async () => {
      try {
        const savedName = await AsyncStorage.getItem('passenger_name');
        const savedPhone = await AsyncStorage.getItem('passenger_phone');
        const savedLanguage = await AsyncStorage.getItem('passenger_language');

        if (savedName) setPassengerName(savedName);
        if (savedPhone) setPhone(savedPhone);
        if (savedLanguage) setLanguage(savedLanguage);
      } catch (error) {
        console.log('Passenger data load error:', error);
      }
    };

    loadPassengerData();
  }, []);

  const normalizePassengerPhone = (value) => {
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("95")) digits = digits.slice(2);
  if (digits.startsWith("0")) digits = digits.slice(1);
  return digits;
};

const continueLogin = async () => {
  const digits = normalizePassengerPhone(phone);

  if (!/^9\d{7,9}$/.test(digits) || password.length < 8) {
    Alert.alert('သတိပြုရန်', 'ဖုန်းနံပါတ်နှင့် Password ကို မှန်ကန်စွာ ထည့်ပါ။');
    return;
  }

  try {
    const email = `mm${digits}@passenger.fasttaxi.app`;
    const { error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) {
      Alert.alert('Login မအောင်မြင်ပါ', 'ဖုန်းနံပါတ် သို့မဟုတ် Password မှားနေပါသည်။ အကောင့်အသစ်ဖွင့်ထားခြင်း ရှိ/မရှိ စစ်ဆေးပါ။');
      return;
    }

    await AsyncStorage.setItem('passenger_phone', digits);
    setPhone(digits);
    setLoggedIn(true);
  } catch (error) {
    Alert.alert('အမှား', 'Login မလုပ်နိုင်ပါ။ အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပါ။');
  }
};

const registerPassenger = async () => {
  const digits = normalizePassengerPhone(phone);

  if (!/^9\d{7,9}$/.test(digits) || password.length < 8) {
    Alert.alert('သတိပြုရန်', 'ဖုန်းနံပါတ်နှင့် Password ကို မှန်ကန်စွာ ထည့်ပါ။ Password အနည်းဆုံး ၈ လုံး ဖြစ်ရပါမည်။');
    return;
  }

  try {
    const { data, error } = await supabase.functions.invoke('passenger-auth-', {
      body: { phone: digits, password },
    });

    if (error || !data?.success) {
      Alert.alert('အကောင့်ဖွင့်မရပါ', data?.error || error?.message || 'ထပ်မံကြိုးစားပါ။');
      return;
    }

    const email = `mm${digits}@passenger.fasttaxi.app`;
    const { error: loginError } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (loginError) {
      Alert.alert('အကောင့်ဖွင့်ပြီးပါပြီ', 'အကောင့်ဖွင့်ပြီးပါပြီ။ Login ခလုတ်ဖြင့် ဝင်ပါ။');
      return;
    }

    await AsyncStorage.setItem('passenger_phone', digits);
    setPhone(digits);
    setLoggedIn(true);
    Alert.alert('အောင်မြင်ပါသည်', 'Fast Taxi အကောင့်ဖွင့်ပြီးပါပြီ။');
  } catch (error) {
    Alert.alert('အမှား', 'အကောင့်ဖွင့်မရပါ။ အင်တာနက်ချိတ်ဆက်မှုကို စစ်ဆေးပါ။');
  }
};

const getCurrentLocation = async () => {
    try {
      setLocationLoading(true);

      const permission = await Location.requestForegroundPermissionsAsync();

      if (permission.status !== 'granted') {
        Alert.alert(
          'GPS ခွင့်ပြုချက်',
          'လက်ရှိတည်နေရာပြရန် ဖုန်း Settings မှ Location ခွင့်ပြုပေးပါ။'
        );
        return;
      }

      const result = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced
      });

      const coords = {
        latitude: result.coords.latitude,
        longitude: result.coords.longitude
      };

      setCurrentLocation(coords);
      setMapRegion({
        ...coords,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02
      });

      if (!pickup.trim()) {
        setPickup(`${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
        setPickupCoords(coords);
      }
    } catch (error) {
      Alert.alert('GPS အမှား', 'တည်နေရာရယူ၍ မရပါ။ GPS ဖွင့်ထားကြောင်း စစ်ဆေးပါ။');
    } finally {
      setLocationLoading(false);
    }
  };

  useEffect(() => {
    if (loggedIn) {
      getCurrentLocation();
    }
  }, [loggedIn]);

  const calculateRouteDistance = async () => {
    if (!pickupCoords || !destinationCoords) {
      throw new Error('Pickup နှင့် Destination ကို မြေပုံပေါ်တွင် ရွေးပေးပါ။');
    }

    const url = `https://router.project-osrm.org/route/v1/driving/${pickupCoords.longitude},${pickupCoords.latitude};${destinationCoords.longitude},${destinationCoords.latitude}?overview=false`;

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error('လမ်းကြောင်း ရယူ၍ မရပါ။');
    }

    const result = await response.json();

    if (!result.routes || !result.routes.length) {
      throw new Error('ကားလမ်းကြောင်း မတွေ့ပါ။');
    }

    return {
      distanceKm: result.routes[0].distance / 1000,
      durationMinutes: result.routes[0].duration / 60
    };
  };

  const requestRide = async () => {
    if (!pickup.trim() || !destination.trim()) {
      Alert.alert('ခရီးစဉ်အချက်အလက်', 'စတင်မည့်နေရာနှင့် သွားမည့်နေရာကို ဖြည့်ပေးပါ။');
      return;
    }

    const car = cars.find((item) => item.id === selectedCar);
    let route;
    try {
      route = await calculateRouteDistance();
    } catch (error) {
      Alert.alert('လမ်းကြောင်း အမှား', error.message);
      return;
    }

    const estimatedFare = Math.round(route.distanceKm * fareRate);


    Alert.alert(
      'ခရီးစဉ် အတည်ပြုရန်',
      `စတင်မည့်နေရာ - ${pickup}\nသွားမည့်နေရာ - ${destination}\nကားအမျိုးအစား - ${car.name}\nခရီးအကွာအဝေး - ${route.distanceKm.toFixed(2)} KM\nခန့်မှန်းကြာချိန် - ${Math.round(route.durationMinutes)} မိနစ်\nခန့်မှန်းယာဉ်ခ - ${estimatedFare.toLocaleString()} ကျပ်\n\nဒီခရီးစဉ်ကို အတည်ပြုပါသလား။`,
      [
        {
          text: 'ပြန်ပြင်မည်',
          style: 'cancel'
        },
        {
          text: 'အတည်ပြုမည်',
          onPress: () => {
            const newRide = {
              id: String(Date.now()),
              pickup: pickup.trim(),
              destination: destination.trim(),
              carName: car.name,
              status: 'pending',
              date: new Date().toLocaleString('my-MM'),
              fare: estimatedFare,
        distanceKm: Number(route.distanceKm.toFixed(2)),
        durationMinutes: Math.round(route.durationMinutes)
            };

            setTripHistory((old) => [newRide, ...old]);
            setActiveRide(newRide);
            setRideStatus('pending');
            setActiveTab('trips');

            Alert.alert(
              'ခရီးစဉ် မှတ်တမ်းတင်ပြီးပါပြီ',
              'ယာယီမှတ်တမ်းအဖြစ် သိမ်းထားပါပြီ။ Driver ရှာဖွေမှုကို Supabase ချိတ်ဆက်ပြီးမှ စတင်နိုင်ပါမည်။'
            );
          }
        }
      ]
    );
  };

  if (!loggedIn) {
    return (
      <SafeAreaView style={styles.loginSafe}>
        <StatusBar barStyle="light-content" backgroundColor="#111111" />
        <KeyboardAvoidingView
          style={styles.container}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView contentContainerStyle={styles.loginContent}>
            <View style={styles.logoCircle}>
              <Text style={styles.logoCar}>🚕</Text>
            </View>
            <Text style={styles.brand}>FAST TAXI</Text>
            <Text style={styles.tagline}>သင့်ခရီးစဉ်တိုင်းအတွက် ယုံကြည်စိတ်ချရသော Taxi</Text>

            <View style={styles.loginCard}>
              <Text style={styles.loginTitle}>မင်္ဂလာပါ 👋</Text>
              <Text style={styles.loginSubtitle}>
                Fast Taxi မှ ကြိုဆိုပါတယ်။{'\n'}စတင်အသုံးပြုရန် ဖုန်းနံပါတ်ထည့်ပါ။
              </Text>
              <Text style={styles.label}>ဖုန်းနံပါတ်</Text>
              <View style={styles.phoneBox}>
                <Text style={styles.countryCode}>+95</Text>
                <TextInput
                  style={styles.phoneInput}
                  placeholder="9xxxxxxxxx"
                  placeholderTextColor="#888"
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                  maxLength={11}
                />
              </View>
              <Text style={styles.label}>Password</Text>
<View style={styles.phoneBox}>
  <TextInput
    style={styles.phoneInput}
    placeholder="Password အနည်းဆုံး ၈ လုံး"
    placeholderTextColor="#888"
    value={password}
    onChangeText={setPassword}
    secureTextEntry
    autoCapitalize="none"
  />
</View>
<TouchableOpacity style={styles.yellowButton} onPress={continueLogin}>
                <Text style={styles.yellowButtonText}>ဆက်လက်လုပ်ဆောင်မည်</Text>
                <Text style={styles.arrow}>›</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.yellowButton, { backgroundColor: '#222', marginTop: 12 }]}
                onPress={registerPassenger}
              >
                <Text style={[styles.yellowButtonText, { color: '#FFD400' }]}>
                  အကောင့်အသစ်ဖွင့်ရန်
                </Text>
                <Text style={styles.arrow}>›</Text>
              </TouchableOpacity>
              <Text style={styles.loginNote}>
                ဖုန်းနံပါတ်နှင့် Password ဖြင့် Login / Register ပြုလုပ်နိုင်ပါသည်။
              </Text>
            </View>
            <Text style={styles.footer}>မြန်ဆန် • လုံခြုံ • ယုံကြည်စိတ်ချရ</Text>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.homeSafe}>
      <StatusBar barStyle="dark-content" backgroundColor="#FFC928" />
      <View style={styles.header}>
        <View>
          <Text style={styles.headerSmall}>မင်္ဂလာပါ 👋</Text>
          <Text style={styles.headerBrand}>FAST TAXI</Text>
        </View>
        <TouchableOpacity
          style={styles.profileButton}
          onPress={() => setActiveTab('profile')}
        >
          <Text style={styles.profileIcon}>👤</Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'home' ? (
        <ScrollView style={styles.homeScroll} contentContainerStyle={styles.homeContent}>
          <Text style={styles.sectionTitle}>ဘယ်ကို သွားချင်ပါသလဲ?</Text>
          <Text style={styles.sectionSubtitle}>သင့်ခရီးစဉ်အတွက် ကားတစ်စီး ရွေးချယ်လိုက်ပါ။</Text>

          <View style={styles.mapContainer}>
            <MapView
          style={styles.map}
          region={mapRegion}
          scrollEnabled
          zoomEnabled
          onPress={(event) => {
            const coords = event.nativeEvent.coordinate;
            if (mapSelectMode === 'pickup') {
              setPickupCoords(coords);
              setPickup(`${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
            } else {
              setDestinationCoords(coords);
              setDestination(`${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
            }
          }}
        >
          <Marker
            coordinate={pickupCoords || currentLocation || YANGON}
            title="📍 Pickup နေရာ"
            description="စတင်မည့်နေရာ"
            pinColor="green"
          />
          {destinationCoords && (
            <Marker
              coordinate={destinationCoords}
              title="🏁 Destination နေရာ"
              description="သွားမည့်နေရာ"
              pinColor="red"
            />
          )}
        </MapView>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 10, padding: 8 }}>
            <TouchableOpacity
              onPress={() => setMapSelectMode('pickup')}
              style={{ backgroundColor: mapSelectMode === 'pickup' ? '#F5C400' : '#555', padding: 12, borderRadius: 8 }}
            >
              <Text style={{ color: '#000', fontWeight: 'bold' }}>📍 Pickup ရွေးရန်</Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setMapSelectMode('destination')}
              style={{ backgroundColor: mapSelectMode === 'destination' ? '#F5C400' : '#555', padding: 12, borderRadius: 8 }}
            >
              <Text style={{ color: '#000', fontWeight: 'bold' }}>🏁 Destination ရွေးရန်</Text>
            </TouchableOpacity>
          </View>

            <View style={styles.mapLabel}>
              <Text style={styles.mapLabelText}>📍 မြေပုံနှင့် တည်နေရာ</Text>
            </View>
          </View>

          <View style={styles.gpsRow}>
            <Text style={styles.gpsStatus}>
              {locationLoading ? '📡 GPS တည်နေရာ ရယူနေသည်...' : currentLocation ? '🟢 GPS တည်နေရာ ရရှိပါပြီ' : '📍 GPS တည်နေရာ မရသေးပါ'}
            </Text>
            <TouchableOpacity
              style={styles.gpsButton}
              onPress={getCurrentLocation}
              disabled={locationLoading}
            >
              <Text style={styles.gpsButtonText}>
                {locationLoading ? 'ခဏစောင့်ပါ' : '📍 ကျွန်ုပ်၏တည်နေရာ'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.locationCard}>
            <View style={styles.locationRow}>
              <Text style={styles.locationDot}>●</Text>
              <TextInput
                style={styles.locationInput}
                placeholder="စတင်မည့်နေရာ"
                placeholderTextColor="#888"
                value={pickup}
                onChangeText={(text) => { setPickup(text); setPickupCoords(null); }}
              />
            </View>
            <View style={styles.locationDivider} />
            <View style={styles.locationRow}>
              <Text style={styles.destinationDot}>●</Text>
              <TextInput
                style={styles.locationInput}
                placeholder="သွားမည့်နေရာ"
                placeholderTextColor="#888"
                value={destination}
                onChangeText={(text) => { setDestination(text); setDestinationCoords(null); }}
              />
            </View>
          </View>

          <Text style={styles.sectionTitle}>ကားအမျိုးအစား ရွေးချယ်ပါ</Text>
          {cars.map((car) => (
            <TouchableOpacity
              key={car.id}
              style={[
                styles.carCard,
                selectedCar === car.id && styles.carCardSelected
              ]}
              onPress={() => setSelectedCar(car.id)}
            >
              <Text style={styles.carIcon}>{car.icon}</Text>
              <View style={styles.carInfo}>
                <Text style={styles.carName}>{car.name}</Text>
                <Text style={styles.carPrice}>{car.price}</Text>
              </View>
              <View style={[
                styles.radio,
                selectedCar === car.id && styles.radioSelected
              ]}>
                {selectedCar === car.id && <View style={styles.radioInner} />}
              </View>
            </TouchableOpacity>
          ))}

          <TouchableOpacity style={styles.bookButton} onPress={requestRide}>
            <Text style={styles.bookButtonText}>🚕  ကားခေါ်မည်</Text>
          </TouchableOpacity>
          <Text style={styles.bottomNote}>ခရီးစဉ်နှုန်းထားကို ကားမခေါ်မီ အတည်ပြုနိုင်ပါမည်။</Text>
        </ScrollView>
      ) : activeTab === 'trips' ? (
        <ScrollView style={styles.pageScroll} contentContainerStyle={styles.pageContent}>
          <Text style={styles.pageHeading}>ခရီးစဉ်မှတ်တမ်း</Text>
          <Text style={styles.pageSubtitle}>သင့်ရဲ့ ခရီးစဉ်အခြေအနေများ</Text>

          {tripHistory.length === 0 ? (
            <View style={styles.infoCard}>
              <Text style={styles.largePageIcon}>🧾</Text>
              <Text style={styles.cardHeading}>ခရီးစဉ် မရှိသေးပါ</Text>
              <Text style={styles.cardDescription}>
                သင်ကားခေါ်ယူပြီး ခရီးစဉ်စတင်ပါက မှတ်တမ်းများကို ဒီနေရာမှာ ပြသပေးပါမယ်။
              </Text>
              <TouchableOpacity
                style={styles.actionButton}
                onPress={() => setActiveTab('home')}
              >
                <Text style={styles.actionButtonText}>🚕  ကားခေါ်ယူရန်</Text>
              </TouchableOpacity>
            </View>
          ) : (
            tripHistory.map((trip) => (
              <View key={trip.id} style={styles.infoCard}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                  <Text style={styles.cardHeading}>🚕 {trip.carName}</Text>
                  <Text style={{ color: '#B77900', fontSize: 12, fontWeight: 'bold' }}>
                    {trip.status === 'pending' ? 'စောင့်ဆိုင်းနေသည်' : trip.status}
                  </Text>
                </View>
                <Text style={styles.profileInfoLabel}>စတင်မည့်နေရာ</Text>
                <Text style={styles.menuButtonText}>{trip.pickup}</Text>
                <View style={styles.profileInfoDivider} />
                <Text style={styles.profileInfoLabel}>သွားမည့်နေရာ</Text>
                <Text style={styles.menuButtonText}>{trip.destination}</Text>
                <View style={styles.profileInfoDivider} />
                <Text style={styles.profileInfoLabel}>ရက်စွဲ</Text>
                <Text style={styles.menuButtonText}>{trip.date}</Text>
                <Text style={styles.noticeText}>ယာဉ်မောင်းရှာဖွေမှုကို Supabase ချိတ်ဆက်ပြီးနောက် စတင်ပါမည်။</Text>
              </View>
            ))
          )}
        </ScrollView>
      ) : activeTab === 'messages' ? (
        <ScrollView style={styles.pageScroll} contentContainerStyle={styles.pageContent}>
          <Text style={styles.pageHeading}>စာတိုများ</Text>
          <Text style={styles.pageSubtitle}>ယာဉ်မောင်းနှင့် ဆက်သွယ်ရန်</Text>

          {notifications.length === 0 ? (
            <View style={styles.infoCard}>
              <Text style={styles.largePageIcon}>🔔</Text>
              <Text style={styles.cardHeading}>အသိပေးချက် မရှိသေးပါ</Text>
              <Text style={styles.cardDescription}>
                ယာဉ်မောင်းက ခရီးစဉ်လက်ခံခြင်း၊ ရောက်ရှိခြင်းနှင့် ခရီးစဉ်ပြီးဆုံးခြင်းတို့ကို ဒီနေရာမှာ အသိပေးပါမယ်။
              </Text>
            </View>
          ) : (
            notifications.map((item) => (
              <View key={item.id} style={styles.infoCard}>
                <Text style={styles.cardHeading}>{item.title}</Text>
                <Text style={styles.cardDescription}>{item.message}</Text>
                <Text style={styles.profileInfoLabel}>{item.date}</Text>
              </View>
            ))
          )}

          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>💬  ယာဉ်မောင်းနှင့် စာတို</Text>
            <Text style={styles.noticeText}>
              ယာဉ်မောင်းနှင့် တိုက်ရိုက်စာတိုပို့စနစ်ကို Supabase ချိတ်ဆက်ပြီးနောက် အသုံးပြုနိုင်ပါမယ်။
            </Text>
          </View>

          <View style={styles.noticeCard}>
            <Text style={styles.noticeTitle}>ℹ️  အသိပေးချက်</Text>
            <Text style={styles.noticeText}>
              လုံခြုံစိတ်ချရသော ဆက်သွယ်မှုစနစ်ကို နောက်အဆင့်တွင် ချိတ်ဆက်ပါမယ်။
            </Text>
          </View>
        </ScrollView>
      ) : (
        <ScrollView style={styles.pageScroll} contentContainerStyle={styles.pageContent}>
          <Text style={styles.pageHeading}>ကျွန်ုပ်၏ အကောင့်</Text>
          <Text style={styles.pageSubtitle}>ခရီးသည် ကိုယ်ရေးအချက်အလက်</Text>

          <View style={styles.profileCard}>
            <View style={styles.avatarCircle}>
              <Text style={styles.avatarText}>👤</Text>
            </View>
            {editingProfile ? (
              <View style={{ width: '100%', alignItems: 'center' }}>
                <TextInput
                  style={{
                    backgroundColor: '#FFF',
                    width: '100%',
                    borderRadius: 10,
                    padding: 12,
                    marginTop: 10,
                    color: '#222',
                    textAlign: 'center'
                  }}
                  value={passengerName}
                  onChangeText={setPassengerName}
                  placeholder="ခရီးသည်အမည်"
                />
                <TouchableOpacity
                  style={styles.actionButton}
                  onPress={async () => {
                    if (!passengerName.trim()) {
                      Alert.alert('သတိပြုရန်', 'အမည်ဖြည့်ပေးပါ။');
                      return;
                    }
                    try {
                      const cleanName = passengerName.trim();
                      await AsyncStorage.setItem('passenger_name', cleanName);
                      setPassengerName(cleanName);
                      setEditingProfile(false);
                      Alert.alert('အောင်မြင်ပါပြီ', 'အမည်ကို သိမ်းဆည်းပြီးပါပြီ။');
                    } catch (error) {
                      Alert.alert('သိမ်းဆည်းမှု အမှား', 'အမည်ကို သိမ်း၍ မရပါ။');
                    }
                  }}
                >
                  <Text style={styles.actionButtonText}>သိမ်းမည်</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() => setEditingProfile(false)}
                  style={{ padding: 10 }}
                >
                  <Text style={{ color: '#FFF' }}>မပြင်တော့ပါ</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <Text style={styles.profileName}>{passengerName}</Text>
                <TouchableOpacity
                  onPress={() => setEditingProfile(true)}
                  style={{ marginTop: 10, padding: 8 }}
                >
                  <Text style={{ color: '#FFC928', fontWeight: 'bold' }}>
                    ✏️ အမည်ပြင်ရန်
                  </Text>
                </TouchableOpacity>
              </>
            )}
            <Text style={styles.profilePhone}>+95 {phone}</Text>
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.cardHeading}>အကောင့်အချက်အလက်</Text>
            <View style={styles.profileInfoRow}>
              <Text style={styles.profileInfoLabel}>ဖုန်းနံပါတ်</Text>
              <Text style={styles.profileInfoValue}>+95 {phone}</Text>
            </View>
            <View style={styles.profileInfoDivider} />
            <View style={styles.profileInfoRow}>
              <Text style={styles.profileInfoLabel}>အကောင့်အမျိုးအစား</Text>
              <Text style={styles.profileInfoValue}>ခရီးသည်</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => Alert.alert('အကူအညီ', 'အကူအညီနှင့် Support စနစ်ကို နောက်အဆင့်တွင် ချိတ်ဆက်ပါမည်။')}
          >
            <Text style={styles.menuButtonText}>🛟  အကူအညီနှင့် ပံ့ပိုးမှု</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.menuButton}
            onPress={() => Alert.alert('စည်းမျဉ်းများ', 'စည်းမျဉ်းနှင့် ကိုယ်ရေးလုံခြုံမှု စာမျက်နှာကို နောက်အဆင့်တွင် ထည့်သွင်းပါမည်။')}
          >
            <Text style={styles.menuButtonText}>📄  စည်းမျဉ်းနှင့် ကိုယ်ရေးလုံခြုံမှု</Text>
            <Text style={styles.menuArrow}>›</Text>
          </TouchableOpacity>

          <View style={styles.infoCard}>
            <Text style={styles.cardHeading}>🌐  ဘာသာစကား / Language</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TouchableOpacity
                style={{
                  flex: 1,
                  padding: 13,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: language === 'my' ? '#FFC928' : '#F1F1F1'
                }}
                onPress={async () => {
                  await AsyncStorage.setItem('passenger_language', 'my');
                  setLanguage('my');
                }}
              >
                <Text style={{ color: '#222', fontWeight: 'bold' }}>မြန်မာ</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={{
                  flex: 1,
                  padding: 13,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: language === 'en' ? '#FFC928' : '#F1F1F1'
                }}
                onPress={async () => {
                  await AsyncStorage.setItem('passenger_language', 'en');
                  setLanguage('en');
                }}
              >
                <Text style={{ color: '#222', fontWeight: 'bold' }}>English</Text>
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.infoCard}>
            <Text style={styles.cardHeading}>🚕  About Fast Taxi</Text>
            <Text style={styles.cardDescription}>
              Fast Taxi Passenger App သည် ခရီးသည်များအတွက်
              လွယ်ကူလုံခြုံစွာ Taxi ခေါ်ယူနိုင်ရန် ဖန်တီးထားသော
              ဝန်ဆောင်မှု App ဖြစ်ပါသည်။
            </Text>
            <View style={styles.profileInfoDivider} />
            <View style={styles.profileInfoRow}>
              <Text style={styles.profileInfoLabel}>App Version</Text>
              <Text style={styles.profileInfoValue}>1.0.0</Text>
            </View>
            <View style={styles.profileInfoRow}>
              <Text style={styles.profileInfoLabel}>App Name</Text>
              <Text style={styles.profileInfoValue}>Fast Taxi Passenger</Text>
            </View>
          </View>

          <TouchableOpacity
            style={styles.logoutButton}
            onPress={() => {
              setLoggedIn(false);
              setActiveTab('home');
              setEditingProfile(false);
            }}
          >
            <Text style={styles.logoutText}>အကောင့်မှ ထွက်ရန်</Text>
          </TouchableOpacity>
        </ScrollView>
      )}

      <View style={styles.bottomNav}>
        {[
          { id: 'home', icon: '⌂', label: 'ပင်မ' },
          { id: 'trips', icon: '▤', label: 'ခရီးစဉ်' },
          { id: 'messages', icon: '✉', label: 'စာတို' },
          { id: 'profile', icon: '●', label: 'အကောင့်' },
        ].map((tab) => (
          <TouchableOpacity
            key={tab.id}
            style={styles.navItem}
            onPress={() => setActiveTab(tab.id)}
          >
            <Text style={[styles.navIcon, activeTab === tab.id && styles.navActive]}>
              {tab.icon}
            </Text>
            <Text style={[styles.navLabel, activeTab === tab.id && styles.navActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  loginSafe: { flex: 1, backgroundColor: '#111' },
  loginContent: { flexGrow: 1, justifyContent: 'center', padding: 25 },
  logoCircle: {
    width: 100, height: 100, borderRadius: 50, backgroundColor: '#FFC928',
    alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: 15
  },
  logoCar: { fontSize: 56 },
  brand: { color: '#FFC928', fontSize: 31, fontWeight: '900', textAlign: 'center', letterSpacing: 4 },
  tagline: { color: '#BBB', fontSize: 12, textAlign: 'center', marginTop: 9, marginBottom: 35 },
  loginCard: { backgroundColor: '#202020', borderRadius: 22, padding: 23, borderWidth: 1, borderColor: '#353535' },
  loginTitle: { color: '#FFF', fontSize: 25, fontWeight: 'bold', marginBottom: 10 },
  loginSubtitle: { color: '#BBB', fontSize: 14, lineHeight: 23, marginBottom: 25 },
  label: { color: '#FFF', fontSize: 14, fontWeight: '600', marginBottom: 10 },
  phoneBox: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#303030', borderRadius: 12, borderWidth: 1, borderColor: '#505050', paddingHorizontal: 15, height: 55 },
  countryCode: { color: '#FFC928', fontSize: 16, fontWeight: 'bold', marginRight: 12 },
  phoneInput: { flex: 1, color: '#FFF', fontSize: 16 },
  yellowButton: { height: 56, backgroundColor: '#FFC928', borderRadius: 12, marginTop: 22, alignItems: 'center', justifyContent: 'center' },
  yellowButtonText: { color: '#111', fontSize: 16, fontWeight: 'bold' },
  arrow: { color: '#111', fontSize: 28, fontWeight: 'bold', position: 'absolute', right: 18 },
  loginNote: { color: '#999', fontSize: 11, textAlign: 'center', marginTop: 15 },
  footer: { color: '#BBB', textAlign: 'center', marginTop: 30, fontSize: 13 },
  homeSafe: { flex: 1, backgroundColor: '#F5F5F5' },
  header: { backgroundColor: '#FFC928', paddingHorizontal: 20, paddingVertical: 13, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerSmall: { color: '#333', fontSize: 12 },
  headerBrand: { color: '#111', fontSize: 22, fontWeight: '900', letterSpacing: 2 },
  profileButton: { width: 43, height: 43, borderRadius: 22, backgroundColor: '#FFF2C4', alignItems: 'center', justifyContent: 'center' },
  profileIcon: { fontSize: 23 },
  homeScroll: { flex: 1 },
  homeContent: { padding: 16, paddingBottom: 25 },
  sectionTitle: { color: '#171717', fontSize: 19, fontWeight: 'bold', marginTop: 8 },
  sectionSubtitle: { color: '#777', fontSize: 12, marginTop: 5, marginBottom: 13 },
  mapContainer: { height: 190, borderRadius: 15, overflow: 'hidden', marginBottom: 13 },
  map: { flex: 1 },
  gpsRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 13, gap: 8 },
  gpsStatus: { flex: 1, color: '#555', fontSize: 11 },
  gpsButton: { backgroundColor: '#222', paddingHorizontal: 13, paddingVertical: 10, borderRadius: 9 },
  gpsButtonText: { color: '#FFC928', fontSize: 11, fontWeight: 'bold' },

  mapLabel: { position: 'absolute', top: 10, left: 10, backgroundColor: '#FFF', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 8 },
  mapLabelText: { color: '#222', fontSize: 11, fontWeight: 'bold' },
  locationCard: { backgroundColor: '#FFF', borderRadius: 14, paddingHorizontal: 14, marginBottom: 17, elevation: 2 },
  locationRow: { minHeight: 53, flexDirection: 'row', alignItems: 'center' },
  locationDot: { color: '#20A464', fontSize: 17, marginRight: 12 },
  destinationDot: { color: '#E34D4D', fontSize: 17, marginRight: 12 },
  locationInput: { flex: 1, color: '#222', fontSize: 14 },
  locationDivider: { height: 1, backgroundColor: '#EEE', marginLeft: 28 },
  carCard: { backgroundColor: '#FFF', borderRadius: 13, padding: 13, marginTop: 9, flexDirection: 'row', alignItems: 'center', borderWidth: 1.5, borderColor: '#EEE' },
  carCardSelected: { borderColor: '#E6AC00', backgroundColor: '#FFFCF1' },
  carIcon: { fontSize: 34, width: 53 },
  carInfo: { flex: 1 },
  carName: { color: '#222', fontSize: 14, fontWeight: 'bold' },
  carPrice: { color: '#888', fontSize: 11, marginTop: 4 },
  radio: { width: 21, height: 21, borderRadius: 11, borderWidth: 2, borderColor: '#AAA', alignItems: 'center', justifyContent: 'center' },
  radioSelected: { borderColor: '#D69F00' },
  radioInner: { width: 11, height: 11, borderRadius: 6, backgroundColor: '#D69F00' },
  bookButton: { backgroundColor: '#FFC928', borderRadius: 13, height: 55, alignItems: 'center', justifyContent: 'center', marginTop: 19 },
  bookButtonText: { color: '#111', fontSize: 17, fontWeight: '900' },
  bottomNote: { color: '#888', fontSize: 10, textAlign: 'center', marginTop: 10 },
  bottomNav: { height: 63, backgroundColor: '#FFF', borderTopWidth: 1, borderTopColor: '#EAEAEA', flexDirection: 'row', justifyContent: 'space-around', alignItems: 'center' },
  navItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  navIcon: { color: '#888', fontSize: 20, fontWeight: 'bold' },
  navLabel: { color: '#888', fontSize: 10, marginTop: 3 },
  navActive: { color: '#D69F00', fontWeight: 'bold' },
  emptyPage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 25 },
  emptyIcon: { fontSize: 55, marginBottom: 15 },
  emptyTitle: { color: '#222', fontSize: 18, fontWeight: 'bold' },
  emptyText: { color: '#777', fontSize: 13, textAlign: 'center', marginTop: 10 },
  pageScroll: { flex: 1 },
  pageContent: { padding: 18, paddingBottom: 30 },
  pageHeading: { color: '#171717', fontSize: 22, fontWeight: '900', marginTop: 8 },
  pageSubtitle: { color: '#777', fontSize: 13, marginTop: 6, marginBottom: 20 },
  infoCard: { backgroundColor: '#FFF', borderRadius: 16, padding: 20, marginBottom: 15, elevation: 2 },
  largePageIcon: { fontSize: 48, textAlign: 'center', marginBottom: 13 },
  cardHeading: { color: '#222', fontSize: 17, fontWeight: 'bold', marginBottom: 10 },
  cardDescription: { color: '#777', fontSize: 13, lineHeight: 22, textAlign: 'center' },
  actionButton: { backgroundColor: '#FFC928', borderRadius: 11, padding: 15, alignItems: 'center', marginTop: 20 },
  actionButtonText: { color: '#111', fontSize: 15, fontWeight: 'bold' },
  noticeCard: { backgroundColor: '#FFF8DF', borderRadius: 13, padding: 15 },
  noticeTitle: { color: '#765900', fontSize: 14, fontWeight: 'bold', marginBottom: 7 },
  noticeText: { color: '#806B32', fontSize: 12, lineHeight: 20 },
  profileCard: { backgroundColor: '#222', borderRadius: 17, padding: 22, alignItems: 'center', marginBottom: 16 },
  avatarCircle: { width: 76, height: 76, borderRadius: 38, backgroundColor: '#FFC928', alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  avatarText: { fontSize: 38 },
  profileName: { color: '#FFF', fontSize: 17, fontWeight: 'bold' },
  profilePhone: { color: '#FFC928', fontSize: 14, marginTop: 7 },
  profileInfoRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 13 },
  profileInfoLabel: { color: '#777', fontSize: 13 },
  profileInfoValue: { color: '#222', fontSize: 13, fontWeight: 'bold' },
  profileInfoDivider: { height: 1, backgroundColor: '#EEE' },
  menuButton: { backgroundColor: '#FFF', borderRadius: 12, padding: 16, marginBottom: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  menuButtonText: { color: '#333', fontSize: 13, fontWeight: '600' },
  menuArrow: { color: '#999', fontSize: 23 },
  logoutButton: { backgroundColor: '#FFC928', paddingHorizontal: 35, paddingVertical: 13, borderRadius: 10, marginTop: 25 },
  logoutText: { color: '#111', fontWeight: 'bold' },
});
